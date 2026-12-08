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
import { tokenize, parse, writeTargets, commandName, toPosix } from './switchboard-write.mjs';

export const KINDS = Object.freeze(['test', 'build', 'lint', 'typecheck']);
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
 * The project's verify commands. `verify.profiles.<kind>` replaces what was detected for that
 * kind. status: "detected" (a stack was recognised), "configured" (none was, the commands come
 * from the configuration only) or "not-detected".
 */
export function verifyProfile(root, cfg = {}, data = loadStacks()) {
  const stacks = detectStacks(root, data);
  const commands = Object.fromEntries(KINDS.map((k) => [k, []]));
  for (const stack of stacks) {
    for (const [kind, cmd] of Object.entries(stackCommands(root, stack))) if (!commands[kind].includes(cmd)) commands[kind].push(cmd);
  }
  const configured = [];
  const profiles = isObject(cfg?.verify?.profiles) ? cfg.verify.profiles : {};
  for (const kind of KINDS) {
    if (Array.isArray(profiles[kind]) && profiles[kind].length) { commands[kind] = [...profiles[kind]]; configured.push(kind); }
  }
  const status = stacks.length ? 'detected' : configured.length ? 'configured' : 'not-detected';
  return { status, stacks: stacks.map((s) => s.id), commands, configured };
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

function classify(seg, data, profiles) {
  if (!seg.name) return null;
  for (const kind of KINDS) {
    for (const configured of profiles?.[kind] ?? []) {
      const c = parse(tokenize(String(configured)).segments[0] ?? []);
      if (c.name && c.name === seg.name && c.args.every((a, i) => seg.args[i] === a)) return { kind, runner: runnerOf(seg, data), stack: null };
    }
  }
  const [name, args] = unwrap(seg.name, seg.args, data.wrappers);
  const hit = data.patterns.find((p) => matches(p, seg.name, seg.args)) ?? data.patterns.find((p) => matches(p, name, args));
  return hit ? { kind: hit.kind, runner: hit.runner, stack: hit.stack } : null;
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
export function commandEvents(line, { data = loadStacks(), profiles = null } = {}) {
  let tokenised;
  try { tokenised = tokenize(String(line ?? '')); } catch { return []; }
  const { segments, meta } = tokenised;
  const segs = segments.map((ws) => parse(ws));
  const state = { cwd: '' };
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
      const v = classify(seg, data, profiles);
      if (v) { verifies.push({ ...v, at: j }); continue; }
      let targets = [];
      try { targets = writeTargets(seg, state); } catch { targets = []; }
      const file = targets.map(([t]) => toPosix(String(t ?? ''))).filter((t) => t && t !== '.' && !/^(?:nul|con|\$null)$/i.test(t) && !data.scratchPrefixes.some((p) => t.startsWith(p))).pop();
      if (file) written = file;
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
      events.push({ type: 'write', file: written });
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

/** The `foundry doctor` line: ok, or could-not-measure when "verified" has no meaning here. */
export function verifyProfileCheck(root, cfg = {}) {
  let profile;
  try {
    profile = verifyProfile(root, cfg);
  } catch (err) {
    return { status: 'cnm', label: `verify profile: could-not-measure — data/stacks.json cannot be read (${err.message})` };
  }
  // With the gate switched off nothing reads the profile, so its absence blocks nothing.
  const gateOff = cfg.verifyOnStop === false || cfg.enforcement === 'off';
  const unmeasured = gateOff ? 'note' : 'cnm';
  const how = 'set "verify": { "profiles": { "test": ["<command>"] } } in .foundry/config.json';
  if (profile.status === 'not-detected') {
    return { status: unmeasured, label: `verify profile: not detected — no known stack at the project root and no verify.profiles; a completion claim cannot be verified here${gateOff ? ' (the gate is off)' : ''}`, detail: how };
  }
  const lines = KINDS.filter((k) => profile.commands[k].length).map((k) => `${k}: ${profile.commands[k].join(' | ')}${profile.configured.includes(k) ? ' (verify.profiles)' : ''}`);
  const name = profile.stacks.length ? profile.stacks.join(', ') : 'configured';
  if (!profile.commands.test.length) {
    return { status: unmeasured, label: `verify profile: ${name} — no test command; "done" cannot be verified here`, detail: [...lines, how].join('\n') };
  }
  return { status: 'ok', label: `verify profile: ${name} (${KINDS.filter((k) => profile.commands[k].length).join(', ')})`, detail: lines.join('\n') };
}
