/**
 * Benign corpus per blocking gate (ROADMAP M100, REQ-ECCP-033): commands that look like the thing
 * a gate guards against and are ordinary work. `emberdoor gates corpus` runs every one through the
 * real hook of its gate in a throwaway project and prints, per gate, how many were blocked out of
 * how many: the false-block rate WITH its denominator. A gate default is not raised to `block`
 * without this figure (ROADMAP M100).
 *
 * A row is a `command` for guard-bash, or the `input` that Claude Code hands to `hook`, with the `config`,
 * the `files`, the `env` and the `transcript` it needs; `grow` writes a long command. A row marked `control`
 * must be refused by its gate: when one passes, the gate judged nothing and a 0 would mean nothing, so the
 * run is could-not-measure. That the secret detectors find a secret is proved by their own tests: no
 * secret, real or made up, is kept here.
 *
 * What a rate is worth: these rows were written by hand, by whoever wrote the gate. They show the kinds of
 * ordinary work that were thought of, not how often a gate is wrong in use.
 *
 * Exit codes: 0 no benign command blocked, 1 at least one was (a violation), 2 could not measure.
 * Node standard library only; nothing leaves the machine; the corpus lines are never printed,
 * only gate ids and integers.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { wilson } from './gate-labels.mjs';
import { loadRuntimeSupport } from './preflight.mjs';
import { compareVersions } from './runtime-version.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CORPUS_FILE = path.join(HERE, '..', 'data', 'gate-benign-corpus.jsonl');
const HOOKS = path.join(HERE, '..', 'hooks');
const HOOK_NAMES = new Set(['guard-bash', 'guard-write', 'guard-test-authorization', 'connector-gate', 'stop-verify']);
const GATE_ID = /^[a-z0-9][a-z0-9-]{0,63}(?::[a-z0-9][a-z0-9-]{0,63})?$/;
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
/** The question about production is off until a project lists its own commands: it is measured with this list, and with no agreed change. */
const PRODUCTION = [
  { command: 'kubectl apply', target: 'shop', when: ['shop-prod'], unless: ['--dry-run=client'] }, { command: 'terraform apply', target: 'network' }, { command: 'npm run deploy:prod', target: 'shop' },
  { command: 'git push', target: 'shop', when: ['main'], unless: ['--dry-run'] }, { command: 'docker compose up', target: 'shop', when: ['prod', 'prod.example.com'] }, { command: 'rsync', target: 'shop', when: ['prod'] },
];
/** The gates held by another hook than guard-bash, and the settings their rows are measured with. */
const ELSEWHERE = { 'production-change': { hook: 'guard-test-authorization', config: { service: { changeGate: { enabled: true, commands: PRODUCTION } } } } };

/** Parse the corpus: `{ entries, rejected }`. An entry has an `id`, a `gate`, and a `command` or a `hook` with its `input`. */
// A row that looks like a secret is stored cut by this mark, so that no detector matches the file.
const CUT = '$SPLIT';

export function parseCorpus(text) {
  const entries = [];
  let rejected = 0;
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue;
    try {
      const o = JSON.parse(line.replaceAll(CUT, ''));
      if (o && typeof o.id === 'string' && GATE_ID.test(o.gate ?? '') && typeof o.command === 'string' && o.command) entries.push({ id: o.id, gate: o.gate, command: o.command });
      else if (o && typeof o.id === 'string' && GATE_ID.test(o.gate ?? '') && HOOK_NAMES.has(o.hook) && isObject(o.input)) entries.push(o);
      else rejected += 1;
    } catch { rejected += 1; }
  }
  return { entries, rejected };
}

const STATE = `.${'emberdoor'}`;
const SESSION = 'corpus';

/** The `AI_AGENT` of a row: `$NEWEST` is the newest Claude Code this version was checked on, `$NEXT` the one after. */
function agentName(text) {
  const newest = [...loadRuntimeSupport().checked].sort(compareVersions).pop().split('.').map(Number);
  const next = [...newest.slice(0, -1), newest.at(-1) + 1];
  return text.replace('$NEWEST', newest.join('-')).replace('$NEXT', next.join('-'));
}

/** A throwaway project with what the row needs in it. */
function project(row) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-corpus-')));
  const put = (name, text) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    return file;
  };
  fs.mkdirSync(path.join(root, '.git'));
  put(path.join(STATE, 'config.json'), JSON.stringify({ hookTiming: false, ...ELSEWHERE[row.gate]?.config, ...row.config }));
  for (const [name, value] of Object.entries(row.files ?? {})) put(name, JSON.stringify(value));
  const transcript = row.transcript ? put(path.join('.git', 'transcript.jsonl'), row.transcript.map((l) => `${JSON.stringify(l)}\n`).join('')) : null;
  return { root, transcript };
}

/** What Claude Code would hand the hook for this row. */
function payload(row, { root, transcript }) {
  const input = row.command ? { tool_name: 'Bash', tool_input: { command: row.command } } : row.input;
  const grown = row.grow ? { tool_input: { ...input.tool_input, command: `${row.grow.before}${row.grow.text.repeat(row.grow.times)}${row.grow.after}` } } : {};
  return { session_id: SESSION, cwd: root, hook_event_name: 'PreToolUse', tool_use_id: 'toolu_corpus', ...(transcript ? { transcript_path: transcript } : {}), ...input, ...grown };
}

/** Did the gate of this row stop it? A denial counts, whichever gate it comes from; a question counts when it is this gate's own. */
function stopped(row, root, r) {
  if (r.status === 2 || /"permissionDecision"\s*:\s*"deny"|"decision"\s*:\s*"block"/.test(r.stdout)) return true;
  if (!/"permissionDecision"\s*:\s*"ask"/.test(r.stdout)) return false;
  if (row.command) return true;
  const log = path.join(root, STATE, 'metrics', 'events.jsonl');
  const events = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  return events.some((e) => e.kind === 'gate_escalated' && e.gate === row.gate);
}

/** Run one row through its hook; true when the hook blocked it. */
function blocked(row) {
  const place = project(row);
  try {
    const { EMBERDOOR_PROJECT_DIR: _p, CLAUDE_PROJECT_DIR: _c, ...clean } = process.env;
    const env = Object.fromEntries(Object.entries(row.env ?? {}).map(([k, v]) => [k, agentName(String(v))]));
    const r = spawnSync(process.execPath, [path.join(HOOKS, `${row.hook ?? ELSEWHERE[row.gate]?.hook ?? 'guard-bash'}.mjs`)], {
      input: JSON.stringify(payload(row, place)), encoding: 'utf8', cwd: place.root, env: { ...clean, ...env }, timeout: 20_000,
    });
    // 0 is a pass (perhaps with a decision on stdout) and 2 a block. Anything else (a module that
    // fails to load exits 1) is a hook that did not judge the call: not a pass (M100 review F6).
    if (r.error || (r.status !== 0 && r.status !== 2)) throw new Error('hook did not run');
    return stopped(row, place.root, r);
  } finally {
    fs.rmSync(place.root, { recursive: true, force: true });
  }
}

/** The control of guard-bash, which every install must block; the other gates keep theirs in the corpus. */
const SHELL_CONTROL = { gate: 'git-push-force', command: ['git', 'push', '--force', 'origin', 'main'].join(' ') };

/** `{ rows: [{ gate, blocked, total }], total, blockedTotal }`; throws when a hook cannot run or a control passes. */
export function measure(entries) {
  for (const control of [SHELL_CONTROL, ...entries.filter((e) => e.control)]) {
    if (!blocked(control)) throw new Error(`the control of ${control.gate} was not blocked`);
  }
  const by = new Map();
  const benign = entries.filter((e) => !e.control);
  for (const e of benign) {
    const row = by.get(e.gate) ?? { gate: e.gate, blocked: 0, total: 0 };
    by.set(e.gate, { ...row, total: row.total + 1, blocked: row.blocked + (blocked(e) ? 1 : 0) });
  }
  const rows = [...by.values()].sort((a, b) => a.gate.localeCompare(b.gate));
  return { rows, total: benign.length, blockedTotal: rows.reduce((n, r) => n + r.blocked, 0) };
}

const pct = (k, n) => (n ? `${(Math.round((k / n) * 1000) / 10).toFixed(1)}%` : 'n/a');
// The Wilson 95% interval, so 0 of 4 reads as "up to 49%", not as "0%" (M100 review F6).
const ci = (k, n) => (n ? ` (95% interval ${wilson(k, n)[0]}-${wilson(k, n)[1]}%)` : '');

export function render(m) {
  return [
    'Emberdoor gate benign corpus: benign commands blocked / benign commands tried, per gate',
    ...m.rows.map((r) => `${r.gate}: ${r.blocked}/${r.total} blocked, false-block rate ${pct(r.blocked, r.total)}${ci(r.blocked, r.total)}`),
    `all gates: ${m.blockedTotal}/${m.total} blocked, false-block rate ${pct(m.blockedTotal, m.total)}${ci(m.blockedTotal, m.total)}`,
    'Coverage: the gates that refuse a call, and production-change, measured with an example list of commands. Another gate that only asks (a protected path, a settings file, an outward connector, a file not read) has no row: a person answers it.',
    'A gate default is not raised to block without this figure. A small denominator is a wide interval, not a guarantee.',
  ].join('\n');
}

/** `emberdoor gates corpus [file]`; returns the exit code. */
export function corpusCommand(args, { out = console.log, errOut = console.error } = {}) {
  if (args.length > 1) { errOut('usage: emberdoor gates corpus [<corpus.jsonl>]'); return 1; }
  try {
    const { entries, rejected } = parseCorpus(fs.readFileSync(args[0] ?? CORPUS_FILE, 'utf8'));
    if (!entries.length) { out('could-not-measure: the corpus holds no valid entry.'); return 2; }
    const m = measure(entries);
    out(`${render(m)}\nrejected corpus lines: ${rejected}`);
    return m.blockedTotal === 0 ? 0 : 1;
  } catch {
    out('could-not-measure: the corpus could not be read or the gate hook could not run.');
    return 2;
  }
}
