/**
 * Stack detection and command classification, driven by data/stacks.json (ROADMAP M94,
 * REQ-ECCA-005, REQ-ECCS-011).
 *
 *   loadStacks()                 the data, with its command patterns compiled
 *   detectStacks(root, data)     the stacks whose marker files sit at the project root
 *   verifyProfile(root, cfg)     the project's test, build, lint and typecheck commands:
 *                                detected from the data, replaced kind by kind by `verify.profiles`
 *   commandEvents(line, ctx)     what a shell line ran, in order: verification commands by kind,
 *                                and file writes (lib/switchboard-write.mjs, ROADMAP M82)
 *   parseTestCounts / failedTestIds   a known runner's output; null or [] for an unknown one
 *   verifyProfileCheck(root, cfg)     the `foundry doctor` line
 *
 * Nothing here guesses. A stack with no marker is not detected, a kind with no command is
 * absent, a runner the data does not name yields no counts, and an exit code a later command
 * of the same line can hide is reported as masked. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokenize, parse, writeTargets, commandName, toPosix, isAbsolute, CD } from './switchboard-write.mjs';

export const KINDS = Object.freeze(['test', 'build', 'lint', 'typecheck']);
/** What a command in a receipt can be: a KIND, or `check` — a check the project defines whose kind nothing names. */
export const RUN_KINDS = Object.freeze([...KINDS, 'check']);
export const STACKS_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'stacks.json');
const MAX_READ = 512 * 1024;
const MAX_COMMAND = 500;
const MAX_OUTPUT = 400_000;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const words = (cmd) => String(cmd).trim().split(/\s+/).filter(Boolean);

function compile(entry, kind, stack) {
  const cmd = typeof entry === 'string' ? entry : entry.cmd;
  const [head, ...rest] = words(cmd);
  return { name: commandName(head), rest, kind, stack, runner: typeof entry === 'string' ? null : entry.runner ?? null, cmd };
}

let cached = null;
/** Read and compile the data. Throws when the file cannot be read or is not the expected shape. */
export function loadStacks(file = STACKS_FILE) {
  if (file === STACKS_FILE && cached) return cached;
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!isObject(raw) || !Array.isArray(raw.stacks) || !isObject(raw.runners ?? {})) throw new Error(`${file}: not a stacks file`);
  const patterns = [];
  for (const stack of raw.stacks) {
    for (const [kind, entries] of Object.entries(stack.recognise ?? {})) {
      if (!KINDS.includes(kind)) throw new Error(`${file}: stack ${stack.id} recognises unknown kind "${kind}"`);
      for (const entry of entries) patterns.push(compile(entry, kind, stack.id));
    }
  }
  // Longest pattern first: `tsc --build` is a build, `tsc` alone is a typecheck.
  patterns.sort((a, b) => b.rest.length - a.rest.length);
  const runners = Object.fromEntries(Object.entries(raw.runners ?? {}).map(([id, spec]) => [id, Object.fromEntries(
    Object.entries(spec).map(([k, source]) => [k, new RegExp(source, 'gm')]),
  )]));
  const data = {
    ...raw,
    patterns,
    runnerPatterns: runners,
    wrappers: (raw.wrappers ?? []).map((w) => w.map((t) => t.toLowerCase())).sort((a, b) => b.length - a.length),
    docExtensions: new Set(raw.docExtensions ?? []),
    scratchPrefixes: raw.scratchPrefixes ?? [],
  };
  if (file === STACKS_FILE) cached = data;
  return data;
}

/**
 * The data with the project's own stacks ahead of it. `verify.stacks` in .foundry/config.json is
 * a list of entries shaped like those of data/stacks.json (`profile.<kind>` may also be a plain
 * command string): a stack is added without touching a plugin file, and one with the id of a
 * shipped stack replaces it. The configuration file is write-gated, so an agent cannot declare
 * `true` to be the project's test command.
 */
export function stacksFor(cfg = {}, data = loadStacks()) {
  const own = Array.isArray(cfg?.verify?.stacks) ? cfg.verify.stacks.filter((x) => isObject(x) && typeof x.id === 'string') : [];
  if (!own.length) return data;
  const stacks = own.map((stack) => ({
    ...stack,
    markers: Array.isArray(stack.markers) ? stack.markers : [],
    recognise: isObject(stack.recognise) ? stack.recognise : {},
    profile: Object.fromEntries(Object.entries(isObject(stack.profile) ? stack.profile : {}).map(([kind, v]) => [kind,
      (Array.isArray(v) ? v : [v]).map((e) => (typeof e === 'string' ? { cmd: e } : e)).filter((e) => typeof e?.cmd === 'string')])),
  }));
  const ids = new Set(stacks.map((x) => x.id));
  const patterns = [];
  for (const stack of stacks) {
    for (const [kind, entries] of Object.entries(stack.recognise)) {
      if (!KINDS.includes(kind) || !Array.isArray(entries)) continue;
      for (const entry of entries) if (typeof entry === 'string' || typeof entry?.cmd === 'string') patterns.push(compile(entry, kind, stack.id));
    }
    // What a stack proposes it also recognises: declaring the command once is enough.
    for (const [kind, entries] of Object.entries(stack.profile)) {
      if (KINDS.includes(kind)) for (const e of entries) patterns.push(compile(e.cmd, kind, stack.id));
    }
  }
  patterns.sort((x, y) => y.rest.length - x.rest.length);
  return { ...data, stacks: [...stacks, ...data.stacks.filter((x) => !ids.has(x.id))], patterns: [...patterns, ...data.patterns.filter((x) => !ids.has(x.stack))] };
}

/* ------------------------------------------------------------------ the stack-neutral rule */

const MAX_WORKFLOWS = 20;
const MAX_CHECKS = 200;

/** The shell text of every `run:` step of a GitHub workflow and every `script:` item of a GitLab pipeline. */
function ciCommands(text, gitlab) {
  const lines = text.split(/\r?\n/);
  const out = [];
  const indentOf = (l) => l.length - l.trimStart().length;
  for (let i = 0; i < lines.length; i += 1) {
    const m = gitlab ? /^(\s*)script:\s*$/.exec(lines[i]) : /^(\s*)(?:-\s+)?run:\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const base = indentOf(lines[i]) + (/^\s*-\s/.test(lines[i]) ? 2 : 0);
    const value = gitlab ? '|' : m[2].trim();
    if (value && !/^[|>][+-]?\d*$/.test(value)) { out.push(value.replace(/^(['"])(.*)\1$/, '$2')); continue; }
    if (!value) continue; // `run:` as a mapping key (defaults.run), not a step
    const block = [];
    for (i += 1; i < lines.length && (!lines[i].trim() || indentOf(lines[i]) > base - (gitlab ? 1 : 0)); i += 1) {
      if (gitlab && indentOf(lines[i]) <= base && !/^\s*-\s/.test(lines[i])) break;
      const text = gitlab ? lines[i].replace(/^\s*-\s+/, '').replace(/^(['"])(.*)\1$/, '$2') : lines[i].trim();
      if (!text.startsWith('#')) block.push(text); // a shell comment is not a step
    }
    i -= 1;
    out.push(value.startsWith('>') ? block.join(' ') : block.join('\n'));
  }
  return out;
}

/**
 * The checks a project with no recognised stack defines for itself: the commands its CI runs.
 * Set-up commands (`neutral.ignore` in the data) are not checks. Each is `{name, args, kind,
 * command, source}`; kind is told from the words of the command, or is `check`.
 */
export function projectChecks(root, data = loadStacks()) {
  const files = [];
  try {
    const dir = path.join(root, '.github', 'workflows');
    for (const name of fs.readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort().slice(0, MAX_WORKFLOWS)) files.push([path.join(dir, name), `.github/workflows/${name}`, false]);
  } catch { /* no workflows */ }
  files.push([path.join(root, '.gitlab-ci.yml'), '.gitlab-ci.yml', true]);
  const ignore = new Set(data.neutral?.ignore ?? []);
  const words = data.neutral?.kindWords ?? {};
  const checks = [];
  const seen = new Set();
  for (const [file, source, gitlab] of files) {
    const text = readSmall(file);
    if (text === null) continue;
    for (const shell of ciCommands(text, gitlab)) {
      let segments;
      try { ({ segments } = tokenize(shell)); } catch { continue; }
      for (const ws of segments) {
        const seg = parse(ws);
        // A step that cannot run outside the pipeline is not something a session can run to verify.
        if (!/^[A-Za-z][A-Za-z0-9_.-]*$/.test(seg.name) || !/^(?:\.{0,2}\/)?[A-Za-z0-9_.\/-]+$/.test(ws.find((w) => commandName(w) === seg.name) ?? '') || ws.some((w) => /[`$()]/.test(w) || /^[?:+<>=!]+$/.test(w)) || ignore.has(seg.name) || ignore.has(`${seg.name} ${seg.operands[0] ?? ''}`.trim()) || ignore.has(`${seg.name} ${seg.args.slice(0, 2).join(' ')}`)) continue;
        if (seg.args.some((x) => x === '--version' || x === '--help' || x === 'install' || x === 'login')) continue;
        const command = [seg.name, ...seg.args].join(' ').slice(0, MAX_COMMAND);
        if (seen.has(command) || checks.length >= MAX_CHECKS) continue;
        seen.add(command);
        const tokens = new Set(command.toLowerCase().split(/[^a-z0-9-]+/).flatMap((t) => [t, ...t.split('-')]));
        const kind = KINDS.find((k) => (words[k] ?? []).some((w) => tokens.has(w))) ?? 'check';
        checks.push({ name: seg.name, args: seg.args, kind, command, source });
      }
    }
  }
  return checks;
}

/* ------------------------------------------------------------------ detection */

function readSmall(file) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > MAX_READ) return null;
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

function holds(root, when) {
  if (!when) return true;
  if (Array.isArray(when.any)) return when.any.some((w) => holds(root, w));
  if (when.json) {
    const text = readSmall(path.join(root, when.json));
    if (text === null) return false;
    try {
      let node = JSON.parse(text);
      for (const key of String(when.path).split('.')) node = isObject(node) ? node[key] : undefined;
      return typeof node === 'string' ? node.trim() !== '' : node !== undefined && node !== null;
    } catch {
      return false;
    }
  }
  if (when.text) return (readSmall(path.join(root, when.text)) ?? '').includes(when.contains);
  if (when.line) {
    const text = readSmall(path.join(root, when.line));
    return text !== null && new RegExp(when.matches, 'm').test(text);
  }
  if (when.file) return fs.existsSync(path.join(root, when.file));
  return false;
}

/** The stacks of data/stacks.json whose marker sits at `root`, in data order. */
export function detectStacks(root, data = loadStacks()) {
  let names;
  try { names = fs.readdirSync(root); } catch { return []; }
  const present = new Set(names);
  const marked = (m) => (m.startsWith('*.') ? names.some((n) => n.endsWith(m.slice(1))) : present.has(m));
  return data.stacks.filter((s) => s.markers.some(marked));
}

function stackCommands(root, stack) {
  const vars = {};
  for (const [name, spec] of Object.entries(stack.vars ?? {})) {
    vars[name] = (spec.when ?? []).find((w) => holds(root, w))?.value ?? spec.default;
  }
  const out = {};
  for (const [kind, entries] of Object.entries(stack.profile ?? {})) {
    const entry = entries.find((e) => holds(root, e.when));
    if (entry) out[kind] = entry.cmd.replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? `{${v}}`);
  }
  return out;
}

/**
 * What "verified" means in this project, in the order it is decided:
 *   1. `verify.profiles.<kind>`: the commands the project declares. They replace anything detected.
 *   2. a recognised stack: one of `verify.stacks`, then one of data/stacks.json.
 *   3. neither ("project-checks"): the commands the project's CI runs (projectChecks).
 *   4. none of those ("not-detected"): the gate cannot say what a check is here. It warns and
 *      records could-not-measure; it does not block and it does not pass in silence.
 * status: "detected" | "configured" | "project-checks" | "not-detected".
 */
export function verifyProfile(root, cfg = {}, base = loadStacks()) {
  const data = stacksFor(cfg, base);
  const stacks = detectStacks(root, data);
  const commands = Object.fromEntries(KINDS.map((k) => [k, []]));
  for (const stack of stacks) {
    for (const [kind, cmd] of Object.entries(stackCommands(root, stack))) if (KINDS.includes(kind) && !commands[kind].includes(cmd)) commands[kind].push(cmd);
  }
  const configured = [];
  const profiles = isObject(cfg?.verify?.profiles) ? cfg.verify.profiles : {};
  for (const kind of KINDS) {
    if (Array.isArray(profiles[kind]) && profiles[kind].length) { commands[kind] = [...profiles[kind]]; configured.push(kind); }
  }
  // The stack-neutral rule applies only where nothing else says what a check is.
  const checks = !stacks.length && !configured.length ? projectChecks(root, data) : [];
  const status = stacks.length ? 'detected' : configured.length ? 'configured' : checks.length ? 'project-checks' : 'not-detected';
  return { status, stacks: stacks.map((s) => s.id), commands, configured, checks, data };
}

/* ------------------------------------------------------------------ classification */

const isOptionToken = (t) => t.startsWith('-');

/** Does `[name, ...args]` match a compiled pattern? See the `_` note in data/stacks.json. */
function matches(pattern, name, args) {
  if (pattern.name !== name) return false;
  const operands = args.filter((a) => !isOptionToken(a));
  let at = 0;
  let free = false;
  for (const token of pattern.rest) {
    if (token === '*') { free = true; continue; }
    if (isOptionToken(token)) { if (!args.includes(token)) return false; continue; }
    const hit = (a) => a === token || a.startsWith(`${token}:`);
    if (free) {
      const found = operands.findIndex((a, i) => i >= at && hit(a));
      if (found < 0) return false;
      at = found + 1;
      free = false;
    } else {
      if (at >= operands.length || !hit(operands[at])) return false;
      at += 1;
    }
  }
  return true;
}

function unwrap(name, args, wrappers) {
  let tokens = [name, ...args];
  for (let depth = 0; depth < 3; depth += 1) {
    const w = wrappers.find((wr) => wr.every((t, i) => (i === 0 ? commandName(tokens[0] ?? '') : (tokens[i] ?? '').toLowerCase()) === t));
    if (!w) break;
    tokens = tokens.slice(w.length);
    // A wrapper's own options come before the command it runs: `npx --yes jest`.
    while (tokens.length && isOptionToken(tokens[0])) tokens = tokens.slice(1);
  }
  return tokens.length ? [commandName(tokens[0]), tokens.slice(1)] : ['', []];
}

function classify(seg, data, profiles, checks) {
  if (!seg.name) return null;
  for (const kind of KINDS) {
    for (const configured of profiles?.[kind] ?? []) {
      const c = parse(tokenize(String(configured)).segments[0] ?? []);
      if (c.name && c.name === seg.name && c.args.every((a, i) => seg.args[i] === a)) return { kind, runner: runnerOf(seg, data), stack: null };
    }
  }
  const [name, args] = unwrap(seg.name, seg.args, data.wrappers);
  const hit = data.patterns.find((p) => matches(p, seg.name, seg.args)) ?? data.patterns.find((p) => matches(p, name, args));
  if (hit) return { kind: hit.kind, runner: hit.runner, stack: hit.stack };
  const own = (checks ?? []).find((c) => c.name === seg.name && c.args.every((x, i) => seg.args[i] === x));
  return own ? { kind: own.kind, runner: null, stack: null } : null;
}

function runnerOf(seg, data) {
  const [name, args] = unwrap(seg.name, seg.args, data.wrappers);
  return data.patterns.find((p) => p.runner && (matches(p, seg.name, seg.args) || matches(p, name, args)))?.runner ?? null;
}

const SAFE_AFTER = new Set(['&&']);

/**
 * What a shell line ran, in order.
 *
 * @returns {Array<{type:'verify', kind:string, runner:string|null, command:string, masked:boolean}
 *                 |{type:'write', file:string}>}
 * `masked`: the line's exit code does not prove this command's — it is piped into another
 * command without `pipefail`, followed by `;`, `||` or a newline without `set -e`, or sent to the
 * background. A write in the same pipeline as a verification command is that command's output
 * (a log, a report), not an edit.
 */
/* ------------------------------------------------------------------ PowerShell writes */

// The guard's question is "could this touch a protected path", so writeTargets() offers every
// operand of a write cmdlet. The gate's question is "which file was edited", and for a cmdlet the
// content is an operand too: `Set-Content notes.md 'hello'` edits notes.md, not hello.
const PS_WRITES = new Set(['set-content', 'sc', 'add-content', 'ac', 'out-file', 'new-item', 'ni', 'tee-object', 'clear-content', 'clc']);
const PS_COPIES = new Set(['copy-item', 'cpi', 'move-item', 'mi']);
const PS_PATH = ['-path', '-literalpath', '-filepath', '-pspath', '-lp'];
const PS_VALUED = new Set([...PS_PATH, '-destination', '-name', '-value', '-itemtype', '-type', '-encoding', '-inputobject', '-filter', '-include', '-exclude', '-width', '-stream', '-credential', '-variable']);
/** A path the command line does not spell out: a variable, an expression, a substitution. */
const UNKNOWN_FILE = Symbol('unknown file');

/**
 * The file a PowerShell write cmdlet writes. undefined: not such a cmdlet. UNKNOWN_FILE: it is
 * one, and the path is a variable or an expression — an edit all the same, of a file not known.
 */
function powershellTarget(seg) {
  const copies = PS_COPIES.has(seg.name);
  if (!copies && !PS_WRITES.has(seg.name)) return undefined;
  const named = {};
  const positional = [];
  for (let i = 0; i < seg.args.length; i += 1) {
    const key = seg.args[i].toLowerCase();
    if (PS_VALUED.has(key)) { named[key] = seg.args[i + 1]; i += 1; continue; }
    if (/^-[a-z]/.test(key)) continue; // a switch: -Force, -NoNewline, -Append
    positional.push(seg.args[i]);
  }
  const source = PS_PATH.map((o) => named[o]).find((v) => v !== undefined);
  let target = copies ? named['-destination'] ?? positional[source === undefined ? 1 : 0] : source ?? positional[0];
  if (!copies && named['-name'] !== undefined) target = `${String(source ?? positional[0] ?? '.').replace(/[\\/]+$/, '')}/${named['-name']}`;
  if (typeof target !== 'string' || target === '' || /[$()`{}*?]|^@|￾|￿/.test(target)) return UNKNOWN_FILE;
  return target;
}

export function commandEvents(line, { data = loadStacks(), profiles = null, checks = null } = {}) {
  let tokenised;
  try { tokenised = tokenize(String(line ?? '')); } catch { return []; }
  const { segments, meta } = tokenised;
  const segs = segments.map((ws) => parse(ws));
  const state = { cwd: '' };
  const here = (t) => (state.cwd && !isAbsolute(t) ? path.posix.join(state.cwd, t) : t);
  let pipefail = false;
  let errexit = false;
  const events = [];
  for (let i = 0; i < segs.length;) {
    let end = i;
    while (end < segs.length - 1 && meta[end].end === '|') end += 1;
    const verifies = [];
    let written = null;
    for (let j = i; j <= end; j += 1) {
      const seg = segs[j];
      if (seg.name === 'set') {
        if (seg.args.includes('pipefail')) pipefail = true;
        if (seg.args.some((a) => a === 'errexit' || /^-[a-z]*e/.test(a))) errexit = true;
      }
      const v = classify(seg, data, profiles, checks);
      if (v) { verifies.push({ ...v, at: j }); continue; }
      // Enough of `cd` to name the file of `Set-Location src; Set-Content a.ps1 …`.
      if (CD.has(seg.name) && seg.operands.length === 1 && !/[$()`*?~-]/.test(seg.operands[0][0] ?? '$')) {
        const to = toPosix(seg.operands[0]);
        state.cwd = isAbsolute(to) ? to : path.posix.join(state.cwd, to);
        continue;
      }
      const ps = powershellTarget(seg);
      if (ps !== undefined) {
        written = ps === UNKNOWN_FILE ? UNKNOWN_FILE : here(toPosix(ps));
        for (const t of seg.found) if (t) written = here(toPosix(t));
        continue;
      }
      let targets = [];
      try { targets = writeTargets(seg, state); } catch { targets = []; }
      const file = targets.map(([t]) => toPosix(String(t ?? ''))).filter((t) => t && t !== '.' && !/^(?:nul|con|\$null)$/i.test(t) && !data.scratchPrefixes.some((p) => t.startsWith(p))).pop();
      if (file) written = here(file);
    }
    if (verifies.length) {
      let masked = meta[segs.length - 1].end === '&';
      if (end > i && !pipefail && verifies.some((v) => v.at < end)) masked = true;
      for (let j = end; j < segs.length - 1 && !masked; j += 1) {
        const sep = meta[j].end;
        if (SAFE_AFTER.has(sep) || (sep === '|' && j > end)) continue;
        if ((sep === ';' || sep === '\n') && errexit) continue;
        masked = true;
      }
      for (const v of verifies) {
        events.push({ type: 'verify', kind: v.kind, runner: v.runner, command: segments[v.at].join(' ').slice(0, MAX_COMMAND), masked });
      }
    } else if (written) {
      events.push({ type: 'write', file: written === UNKNOWN_FILE ? null : written });
    }
    i = end + 1;
  }
  return events;
}

/* ------------------------------------------------------------------ runner output */

const last = (re, text) => {
  let found = null;
  for (const m of String(text).slice(-MAX_OUTPUT).matchAll(re)) found = m;
  return found;
};

/** `{passed, failed, skipped}` from a known runner's summary; null when the runner is unknown or printed none. */
export function parseTestCounts(runner, output, data = loadStacks()) {
  const spec = runner ? data.runnerPatterns[runner] : null;
  if (!spec || !(spec.passed || spec.failed)) return null;
  const found = Object.fromEntries(['passed', 'failed', 'skipped'].map((k) => [k, spec[k] ? last(spec[k], output) : null]));
  if (!found.passed && !found.failed) return null;
  return Object.fromEntries(Object.entries(found).map(([k, m]) => [k, m ? Number(m[1]) : 0]));
}

/** The ids of the tests a known runner reported as failed, in output order, without repeats. */
export function failedTestIds(runner, output, data = loadStacks()) {
  const spec = runner ? data.runnerPatterns[runner] : null;
  if (!spec?.failedTest) return [];
  const ids = [];
  for (const m of String(output).slice(-MAX_OUTPUT).matchAll(spec.failedTest)) if (m[1] && !ids.includes(m[1])) ids.push(m[1].slice(0, 300));
  return ids.slice(0, 50);
}

/* ------------------------------------------------------------------ doctor */

/**
 * The `foundry doctor` line: what the completion gate accepts as verification here. An unknown
 * stack is a state to report, not a failure to measure: the line is could-not-measure only when
 * the data itself cannot be read.
 */
export function verifyProfileCheck(root, cfg = {}) {
  let profile;
  try {
    profile = verifyProfile(root, cfg);
  } catch (err) {
    return { status: 'cnm', label: `verify profile: could-not-measure — data/stacks.json cannot be read (${err.message})` };
  }
  const how = 'declare the commands: "verify": { "profiles": { "test": ["<command>"] } } in .foundry/config.json (or a whole stack under "verify": { "stacks": [...] })';
  const lines = KINDS.filter((k) => profile.commands[k].length).map((k) => `${k}: ${profile.commands[k].join(' | ')}${profile.configured.includes(k) ? ' (verify.profiles)' : ''}`);
  if (profile.status === 'not-detected') {
    return { status: 'note', label: 'verify profile: not detected — no declared command, no known stack and no CI step to go by; a completion claim is warned about and recorded as could-not-measure, not blocked', detail: how };
  }
  if (profile.status === 'project-checks') {
    const shown = profile.checks.slice(0, 8).map((c) => `${c.kind}: ${c.command} (${c.source})`);
    return { status: 'ok', label: `verify profile: no known stack; accepts the ${profile.checks.length} check(s) this project's CI runs`, detail: [...shown, profile.checks.length > 8 ? `… and ${profile.checks.length - 8} more` : '', `to be exact, ${how}`].filter(Boolean).join('\n') };
  }
  const name = profile.stacks.length ? profile.stacks.join(', ') : 'declared';
  if (!profile.commands.test.length) {
    return { status: 'note', label: `verify profile: ${name} — no test command; a "done" claim needs one`, detail: [...lines, how].join('\n') };
  }
  return { status: 'ok', label: `verify profile: ${name} (${KINDS.filter((k) => profile.commands[k].length).join(', ')})`, detail: lines.join('\n') };
}
