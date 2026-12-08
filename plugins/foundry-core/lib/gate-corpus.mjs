/**
 * Benign corpus per blocking gate (ROADMAP M100, REQ-ECCP-033): commands that look like the thing
 * a gate guards against and are ordinary work. `foundry gates corpus` runs every one through the
 * real guard-bash hook in a throwaway project and prints, per gate, how many were blocked out of
 * how many: the false-block rate WITH its denominator. A gate default is not raised to `block`
 * without this figure (ROADMAP M100).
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

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CORPUS_FILE = path.join(HERE, '..', 'data', 'gate-benign-corpus.jsonl');
const HOOK = path.join(HERE, '..', 'hooks', 'guard-bash.mjs');
const GATE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Parse the corpus: `{ entries, rejected }`. An entry is `{ id, gate, command }`. */
export function parseCorpus(text) {
  const entries = [];
  let rejected = 0;
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue;
    try {
      const o = JSON.parse(line);
      if (o && typeof o.id === 'string' && GATE_ID.test(o.gate ?? '') && typeof o.command === 'string' && o.command) entries.push({ id: o.id, gate: o.gate, command: o.command });
      else rejected += 1;
    } catch { rejected += 1; }
  }
  return { entries, rejected };
}

/** Run one command through guard-bash in `root`; true when the hook blocked or asked. */
function blocked(root, command) {
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }),
    encoding: 'utf8', cwd: root, timeout: 20_000,
  });
  if (r.error || r.status === null) throw new Error('hook did not run');
  return r.status === 2 || /"permissionDecision"\s*:\s*"(?:ask|deny)"/.test(r.stdout);
}

/** `{ rows: [{ gate, blocked, total }], total, blockedTotal }`; throws when the hook cannot run. */
export function measure(entries) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-corpus-')));
  try {
    fs.mkdirSync(path.join(root, '.git'));
    const state = path.join(root, `.${'foundry'}`);
    fs.mkdirSync(state);
    fs.writeFileSync(path.join(state, 'config.json'), '{"hookTiming":false}');
    const by = new Map();
    for (const e of entries) {
      const row = by.get(e.gate) ?? { gate: e.gate, blocked: 0, total: 0 };
      row.total += 1;
      if (blocked(root, e.command)) row.blocked += 1;
      by.set(e.gate, row);
    }
    const rows = [...by.values()].sort((a, b) => a.gate.localeCompare(b.gate));
    return { rows, total: entries.length, blockedTotal: rows.reduce((n, r) => n + r.blocked, 0) };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const pct = (k, n) => (n ? `${(Math.round((k / n) * 1000) / 10).toFixed(1)}%` : 'n/a');

export function render(m) {
  return [
    'Foundry gate benign corpus: benign commands blocked / benign commands tried, per gate',
    ...m.rows.map((r) => `${r.gate}: ${r.blocked}/${r.total} blocked, false-block rate ${pct(r.blocked, r.total)}`),
    `all gates: ${m.blockedTotal}/${m.total} blocked, false-block rate ${pct(m.blockedTotal, m.total)}`,
    'A gate default is not raised to block without this figure. A small denominator is a wide interval, not a guarantee.',
  ].join('\n');
}

/** `foundry gates corpus [file]`; returns the exit code. */
export function corpusCommand(args, { out = console.log, errOut = console.error } = {}) {
  if (args.length > 1) { errOut('usage: foundry gates corpus [<corpus.jsonl>]'); return 1; }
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
