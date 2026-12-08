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
import { tokenize, parse, writeTargets, commandName, toPosix, isAbsolute, CD, IN_PLACE, QUOTED_GT } from './switchboard-write.mjs';

export const KINDS = Object.freeze(['test', 'build', 'lint', 'typecheck']);
/** What a command in a receipt can be: a KIND, or `check` — a check the project defines whose kind nothing names. */
export const RUN_KINDS = Object.freeze([...KINDS, 'check']);
export const STACKS_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'stacks.json');
const MAX_READ = 512 * 1024;
const MAX_COMMAND = 500;
// Only the end of a run's output is parsed: a summary is at the end, and the cost stays bounded.
const MAX_OUTPUT = 64 * 1024;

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
        checks.push({ name: seg.name, raw: headOf(ws).raw, args: seg.args, kind, command, source });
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
  return matchesOperands(pattern, args, operands);
}

/** `args` without the options of `name` that take a value, and without those values. */
function withoutValued(name, args, data) {
  const valued = data.valueOptions?.[name];
  if (!valued) return args;
  const out = [];
  for (let i = 0; i < args.length; i += 1) {
    if (valued.includes(args[i])) { i += 1; continue; }
    out.push(args[i]);
  }
  return out;
}

function matchesOperands(pattern, args, operands) {
  let at = 0;
  let free = false;
  for (const token of pattern.rest) {
    if (token === '*') { free = true; continue; }
    if (isOptionToken(token)) { if (!args.includes(token)) return false; continue; }
    // `test:unit` (a script family) and `:app:test` (a Gradle task of a subproject).
    const hit = (a) => a === token || a.startsWith(`${token}:`) || (a.startsWith(':') && a.endsWith(`:${token}`));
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

/** `timeout 300 cmd`, `nice -n 5 cmd`: utilities that run the command they are given and return its status. */
function stripRunners(tokens) {
  for (let depth = 0; depth < 4; depth += 1) {
    const head = commandName(tokens[0] ?? '');
    let i = 1;
    if (head === 'timeout' || head === 'gtimeout') {
      while (i < tokens.length && isOptionToken(tokens[i])) i += /^(?:-s|-k|--signal|--kill-after)$/.test(tokens[i]) ? 2 : 1;
      tokens = tokens.slice(i + 1); // the duration
    } else if (head === 'nice' || head === 'ionice' || head === 'stdbuf' || head === 'caffeinate' || head === 'chronic') {
      while (i < tokens.length && isOptionToken(tokens[i])) i += /^(?:-n|--adjustment|-c|-p)$/.test(tokens[i]) ? 2 : 1;
      tokens = tokens.slice(i);
    } else break;
  }
  return tokens;
}

function unwrap(name, args, data) {
  let tokens = stripRunners([name, ...args]);
  for (let depth = 0; depth < 3; depth += 1) {
    const w = data.wrappers.find((wr) => wr.every((t, i) => (i === 0 ? commandName(tokens[0] ?? '') === t : t === '<arg>' ? tokens[i] !== undefined && !isOptionToken(tokens[i]) : (tokens[i] ?? '').toLowerCase() === t)));
    if (!w) break;
    tokens = tokens.slice(w.length);
    // A wrapper's own options come before the command it runs: `npx --yes jest`, `npm exec -- jest`.
    while (tokens.length && isOptionToken(tokens[0])) tokens = tokens.slice(1);
    tokens = stripRunners(tokens);
  }
  // `yarn workspace web test` is `yarn test` in one workspace.
  if (commandName(tokens[0] ?? '') === 'yarn' && tokens[1] === 'workspace' && tokens.length > 3) tokens = [tokens[0], ...tokens.slice(3)];
  return tokens.length ? [commandName(tokens[0]), tokens.slice(1)] : ['', []];
}

/** Does the command carry an option that makes it run no check (data: neutralisers)? */
function neutralised(name, args, data) {
  const n = data.neutralisers ?? {};
  const own = n.by?.[name] ?? [];
  const before = args.indexOf('--') < 0 ? args : args.slice(0, args.indexOf('--')).concat(args.slice(args.indexOf('--') + 1));
  const base = (a) => (a.startsWith('-') ? a.split('=')[0] : a);
  for (let i = 0; i < before.length; i += 1) {
    const a = base(before[i]);
    if ((n.any ?? []).includes(a) || (n.any ?? []).includes(before[i])) return true;
    for (const entry of own) {
      if (typeof entry === 'string' ? entry === a : entry[0] === a && before[i + 1] === entry[1]) return true;
    }
  }
  return false;
}

/**
 * A recognised name proves nothing when the word is a path to somewhere else: `/x/fake/jest`.
 * A bare name, `./name` and the places a project keeps its own tools are taken as the tool.
 */
const trustedPath = (raw) => {
  const w = toPosix(String(raw ?? ''));
  return !w.includes('/') || /^(?:\.\/)?(?:(?:node_modules\/\.bin|vendor\/bin|bin|\.?venv\/(?:bin|Scripts))\/)?[\w.@+-]+$/.test(w);
};
const samePath = (a, b) => toPosix(String(a ?? '')).replace(/^\.\//, '') === toPosix(String(b ?? '')).replace(/^\.\//, '');

function classify(seg, data, profiles, checks) {
  if (!seg.name) return null;
  for (const kind of KINDS) {
    for (const configured of profiles?.[kind] ?? []) {
      const ws = tokenize(String(configured)).segments[0] ?? [];
      const c = parse(ws);
      // A declared command is matched on the word as written, not on its basename.
      if (c.name && samePath(headOf(ws).raw, seg.raw) && c.args.every((a, i) => seg.args[i] === a)) return { kind, runner: runnerOf(seg, data), stack: null, neutral: neutralised(seg.name, seg.args.slice(c.args.length), data) };
    }
  }
  const own = (checks ?? []).find((c) => samePath(c.raw ?? c.name, seg.raw) && c.args.every((x, i) => seg.args[i] === x));
  if (own) return { kind: own.kind, runner: null, stack: null, neutral: neutralised(seg.name, seg.args.slice(own.args.length), data) };
  if (!trustedPath(seg.raw)) return null;
  const direct = withoutValued(seg.name, seg.args, data);
  const [name, rest] = unwrap(seg.name, seg.args, data);
  const args = withoutValued(name, rest, data);
  const hit = data.patterns.find((p) => matches(p, seg.name, direct)) ?? data.patterns.find((p) => matches(p, name, args));
  if (!hit) return null;
  return { kind: hit.kind, runner: hit.runner, stack: hit.stack, neutral: neutralised(seg.name, seg.args, data) || neutralised(name, rest, data) };
}

function runnerOf(seg, data) {
  const [name, args] = unwrap(seg.name, seg.args, data);
  return data.patterns.find((p) => p.runner && (matches(p, seg.name, seg.args) || matches(p, name, args)))?.runner ?? null;
}

/* ------------------------------------------------------------------ what a line really ran */

const RUN_PREFIX = new Set(['sudo', 'command', 'builtin', 'exec', 'nohup', 'time', 'env', 'doas']);
// Words that put a command under a condition, a loop, a negation or a group: whether it ran, and
// whether its failure reaches the line's exit status, is then not readable from the words alone.
const COMPOUND = new Set(['!', 'if', 'then', 'else', 'elif', 'fi', 'while', 'until', 'do', 'done', 'for', 'case', 'esac', '{', '}', 'function', 'select', 'coproc']);
// Commands that change what a later word means or what the line's exit status is.
const REWIRES = new Set(['trap', 'alias', 'unalias', 'eval', 'source', '.', 'shopt', 'enable', 'hash', 'exit', 'return']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh']);

/** `source .venv/bin/activate`: sourcing a virtual environment of the project is how its tools are reached. */
const activates = (sg) => (sg.name === 'source' || sg.name === '.') && sg.args.length === 1
  && /^(?:\.\/)?(?:[\w.-]+\/)?\.?venv\/(?:bin|Scripts)\/activate(?:\.(?:sh|fish|csh|ps1))?$/.test(toPosix(sg.args[0]));

/** The word that names the command of a segment, and whether a compound word comes before it. */
function headOf(ws) {
  let compound = false;
  for (const w of ws) {
    if (COMPOUND.has(w)) { compound = true; continue; }
    if (/^[A-Za-z_]\w*=/.test(w) || RUN_PREFIX.has(commandName(w)) || /^\d*[<>]/.test(w)) continue;
    return { raw: w, compound };
  }
  return { raw: '', compound };
}

/**
 * What in a shell line the tokenizer cannot see through: a comment, a here-document, a
 * substitution, a subshell or a function. One pass, no backtracking. null when the line has none.
 */
function lineHazard(line) {
  let quote = null;
  let wordStart = true;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\' && quote === '"') i += 1;
      else if (ch === quote) quote = null;
      wordStart = false;
      continue;
    }
    if (ch === '\\') { i += 1; wordStart = false; continue; }
    if (ch === '"' || ch === "'") { quote = ch; wordStart = false; continue; }
    if (ch === '#' && wordStart) return 'a comment';
    if (ch === '<' && line[i + 1] === '<') return 'a here-document';
    if (ch === '`' || (ch === '$' && line[i + 1] === '(')) return 'a command substitution';
    if (ch === '(' || ch === ')') return 'a subshell or a function';
    wordStart = /\s/.test(ch) || ch === ';' || ch === '&' || ch === '|';
  }
  return quote ? 'an unterminated quote' : null;
}

const SECRET_OPTION = /^(--?[\w.-]*(?:key|token|passw(?:or)?d|secret|credential|auth)[\w.-]*)=(.+)$/i;
/** A command as a receipt shows it: no leading NAME=value, no secret-looking option value, one line. */
function shownCommand(ws) {
  let k = 0;
  while (k < ws.length - 1 && /^[A-Za-z_]\w*=/.test(ws[k])) k += 1;
  const out = [];
  for (let i = k; i < ws.length; i += 1) {
    const m = SECRET_OPTION.exec(ws[i]);
    if (m) { out.push(`${m[1]}=***`); continue; }
    out.push(ws[i]);
    if (/^--?[\w.-]*(?:key|token|passw(?:or)?d|secret|credential)[\w.-]*$/i.test(ws[i]) && i + 1 < ws.length) { out.push('***'); i += 1; }
  }
  // eslint-disable-next-line no-control-regex
  return out.join(' ').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').slice(0, MAX_COMMAND);
}

const SAFE_AFTER = new Set(['&&']);

/**
 * What a shell line ran, in order.
 *
 * @returns {Array<{type:'verify', kind:string, runner:string|null, command:string, masked:boolean, maskedBy:string|null}
 *                 |{type:'write', file:string}>}
 * `masked`: the line's exit code does not prove this command's — it is piped into another
 * command without `pipefail`, followed by `;`, `||` or a newline without `set -e`, or sent to the
 * background. A write in the same pipeline as a verification command is that command's output
 * (a log, a report), not an edit.
 */
/* ------------------------------------------------------------------ which writes are edits */

const inList = (list, v) => (list instanceof Set ? list.has(v) : Array.isArray(list) && list.includes(v));

/** A file whose edit is not a claim that code is done: documentation, a licence, an image, an ignore file. */
export function isNonCode(file, data = loadStacks()) {
  if (typeof file !== 'string' || !file) return false;
  const f = toPosix(file);
  const base = path.posix.basename(f).toLowerCase();
  const ext = /\.([a-z0-9]+)$/.exec(base)?.[1];
  if (inList(data.nonCodeNames, base) || inList(data.nonCodeNames, base.replace(/\.(?:txt|md|rst)$/, ''))) return true;
  // An .mdx page under a source directory is a component, not a note.
  if (ext === 'mdx' && /(?:^|\/)(?:src|app|pages|components)\//.test(f)) return false;
  return Boolean(ext) && (inList(data.docExtensions, ext) || inList(data.nonCodeExtensions, ext));
}

/**
 * A write the gate does not count at all: a scratch file, something under `.foundry/` (the
 * blackboard, receipts, memory), or a path outside the project. The path is normalised first, so
 * `/tmp/../home/me/project/src/a.js` is what it is.
 */
export function ignoredTarget(file, root, data = loadStacks()) {
  const f = path.posix.normalize(toPosix(String(file ?? '')));
  if (!f || f === '.' || /^(?:nul|con|\$null)$/i.test(f)) return true;
  if (!isAbsolute(f)) return /^\.foundry(?:\/|$)/.test(f) || /^\.\.(?:\/|$)/.test(f);
  const r = root ? path.posix.normalize(toPosix(root)).replace(/\/+$/, '') : null;
  if (r && `${f}/`.startsWith(`${r}/`)) return /^\.foundry(?:\/|$)/.test(f.slice(r.length + 1));
  if (r) return true; // outside the project
  return data.scratchPrefixes.some((p) => f.startsWith(p)) || /^[a-z]:\/(?:users\/[^/]+\/appdata\/local\/temp|windows\/temp|te?mp)\//i.test(f);
}

const hasExtension = (t) => /\.[A-Za-z0-9]{1,8}$/.test(t);
const NOT_FILES = new Set(['mkdir', 'md', 'rmdir']);
const REMOVERS = new Set(['rm', 'unlink', 'shred', 'remove-item', 'ri', 'del', 'erase']);
const INTERPRETERS = new Set(['python', 'python3', 'python2', 'node', 'nodejs', 'deno', 'bun', 'ruby', 'perl', 'php']);
const CODE_WRITES = /\b(?:write\w*|appendFile\w*|unlink\w*|rename\w*|rmSync|rmdir\w*|mkdir\w*|copyFile\w*|truncate\w*|file_put_contents|fwrite|shutil\.\w+|os\.(?:remove|replace|rename))\b|\bopen\s*\([^()]{0,300}['"][wax]\+?b?['"]/;
const REWRITE_OFF = new Set(['--check', '--diff', '--dry-run', '--list-different', '-l', '-n', '--help', '--version']);

/** Does the command change files it does not name? `git apply`, `patch`, a formatter, an interpreter one-liner that writes. */
function opaqueWrite(seg, data) {
  if (seg.name === 'patch') return true;
  if (seg.name === 'git') {
    const [sub, next] = seg.operands;
    return ['apply', 'am', 'cherry-pick', 'revert'].includes(sub) || (sub === 'stash' && (next === 'pop' || next === 'apply'));
  }
  if (INTERPRETERS.has(seg.name)) {
    const at = seg.args.findIndex((a) => /^-[A-Za-z]*[ce]$/.test(a) || a === '--eval' || a === 'eval');
    return at >= 0 && CODE_WRITES.test(String(seg.args[at + 1] ?? '').slice(0, 20000));
  }
  const [name, args] = unwrap(seg.name, seg.args, data);
  if ([...seg.args, ...args].some((a) => REWRITE_OFF.has(a))) return false;
  return (data.rewriters ?? []).some(([cmd, flag]) => (cmd === seg.name && (!flag || seg.args.includes(flag))) || (cmd === name && (!flag || args.includes(flag))));
}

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

export function commandEvents(line, { data = loadStacks(), profiles = null, checks = null, root = null, depth = 0 } = {}) {
  let tokenised;
  try { tokenised = tokenize(String(line ?? '')); } catch { return []; }
  const { segments, meta } = tokenised;
  const heads = segments.map((ws) => headOf(ws));
  const segs = segments.map((ws, k) => ({ ...parse(ws), raw: heads[k].raw }));
  // Default deny: unless the line is plain commands, nothing in it has a visible exit status.
  const opaque = lineHazard(String(line ?? '')) !== null || heads.some((h) => h.compound)
    || segs.some((sg) => (REWIRES.has(sg.name) && !activates(sg)) || COMPOUND.has(sg.name)) || meta.some((m) => m.pre || m.end === '(' || m.end === ')' || m.end === '`');
  const inside = (t) => !root || (isAbsolute(t) ? `${toPosix(t)}/`.startsWith(`${toPosix(root).replace(/\/+$/, '')}/`) : !/^\.\.(?:\/|$)/.test(path.posix.normalize(t)));
  let elsewhere = false;
  const state = { cwd: '' };
  const here = (t) => (state.cwd && !isAbsolute(t) ? path.posix.join(state.cwd, t) : t);
  let pipefail = false;
  let errexit = false;
  const events = [];
  for (let i = 0; i < segs.length;) {
    let end = i;
    while (end < segs.length - 1 && meta[end].end === '|') end += 1;
    const verifies = [];
    const written = []; // every file the pipeline wrote; UNKNOWN_FILE for one not known
    for (let j = i; j <= end; j += 1) {
      const seg = segs[j];
      if (seg.name === 'set') {
        for (let a = 0; a < seg.args.length; a += 1) {
          const t = seg.args[a];
          if (/^-[A-Za-z]*e/.test(t)) errexit = true;
          else if (/^\+[A-Za-z]*e/.test(t)) errexit = false;
          if (/^[-+][A-Za-z]*o$/.test(t)) { // `-o pipefail`, `-euo pipefail`
            if (seg.args[a + 1] === 'pipefail') pipefail = t[0] === '-';
            if (seg.args[a + 1] === 'errexit') errexit = t[0] === '-';
            a += 1;
          }
        }
      }
      // `bash -c "npm test"`: the argument is a line of its own.
      if (SHELLS.has(seg.name) && depth < 2) {
        const at = seg.args.findIndex((a) => /^-[A-Za-z]*c$/.test(a));
        if (at >= 0 && typeof seg.args[at + 1] === 'string') {
          for (const e of commandEvents(seg.args[at + 1].replace(new RegExp(QUOTED_GT, 'g'), '>'), { data, profiles, checks, root, depth: depth + 1 })) {
            if (e.type === 'verify') verifies.push({ kind: e.kind, runner: e.runner, at: j, hidden: e.masked ? e.maskedBy : null, command: e.command });
            else written.push(e.file ?? UNKNOWN_FILE);
          }
          continue;
        }
      }
      const v = classify(seg, data, profiles, checks);
      if (v) {
        // A run pointed at another directory says nothing about this project.
        const away = seg.args.some((a, n) => {
          const m = /^(?:--prefix|--cwd|--dir|--directory|--project-dir|--manifest-path|-C)(?:=(.*))?$/.exec(a);
          const value = m ? m[1] ?? seg.args[n + 1] : null;
          return typeof value === 'string' && !inside(value);
        });
        verifies.push({ ...v, at: j, hidden: v.neutral ? 'neutral' : away ? 'elsewhere' : null, command: shownCommand(segments[j]), rewrites: !v.neutral && opaqueWrite(seg, data) });
        continue;
      }
      // Enough of `cd` to name the file of `Set-Location src; Set-Content a.ps1 …`.
      if (CD.has(seg.name) && seg.operands.length === 1 && !inside(here(toPosix(seg.operands[0])))) elsewhere = true;
      if (CD.has(seg.name) && seg.operands.length === 1 && !/[$()`*?~-]/.test(seg.operands[0][0] ?? '$')) {
        const to = toPosix(seg.operands[0]);
        state.cwd = isAbsolute(to) ? to : path.posix.join(state.cwd, to);
        continue;
      }
      const ps = powershellTarget(seg);
      if (ps !== undefined) {
        written.push(ps === UNKNOWN_FILE ? UNKNOWN_FILE : here(toPosix(ps)));
        for (const t of seg.found) if (t) written.push(here(toPosix(t)));
        continue;
      }
      if (opaqueWrite(seg, data)) { written.push(UNKNOWN_FILE); continue; }
      let targets = [];
      try { targets = writeTargets(seg, state); } catch { targets = []; }
      let files = NOT_FILES.has(seg.name) ? seg.found : targets.map(([t]) => String(t ?? ''));
      // Removing a directory, or switching a branch, edits no file by name.
      const branchy = seg.name === 'git' && !seg.args.includes('--') && ['checkout', 'switch', 'reset', 'clean'].includes(seg.operands[0]);
      if (REMOVERS.has(seg.name) || branchy) files = files.filter((t) => hasExtension(t) || seg.found.includes(t));
      if (IN_PLACE.has(seg.name)) {
        // The script of `sed -i 's/a/b/' file` is an operand too, and not a file.
        const at = seg.args.findIndex((a) => /^-[A-Za-z]*[ef]$/.test(a) || a === '--expression' || a === '--file');
        const script = at >= 0 ? seg.args[at + 1] : seg.operands[0];
        files = files.filter((t) => t !== script);
      }
      for (const t of files) if (t) written.push(here(toPosix(t)));
    }
    if (verifies.length) {
      // Why the line's exit status is not this command's: null when it is.
      let hidden = opaque ? 'construct' : elsewhere ? 'elsewhere' : meta[segs.length - 1].end === '&' ? 'background' : null;
      // Before it: only commands joined by `&&`, `;` or a newline. After `a || b`, b may never run.
      for (let k = 0; k < i && !hidden; k += 1) if (!['&&', ';', '\n'].includes(meta[k].end)) hidden = 'list';
      if (!hidden && end > i && !pipefail && verifies.some((v) => v.at < end)) hidden = 'list';
      for (let j = end; j < segs.length - 1 && !hidden; j += 1) {
        const sep = meta[j].end;
        if (SAFE_AFTER.has(sep) || (sep === '|' && j > end && pipefail)) continue;
        if ((sep === ';' || sep === '\n') && errexit) continue;
        hidden = 'list';
      }
      // `eslint --fix` is a lint run and an edit: the edit comes first, so an earlier test run is stale.
      if (verifies.some((v) => v.rewrites)) events.push({ type: 'write', file: null });
      for (const v of verifies) {
        const by = v.hidden ?? hidden;
        events.push({ type: 'verify', kind: v.kind, runner: v.runner, command: v.command, masked: by !== null, maskedBy: by });
      }
    } else {
      const seen = new Set();
      for (const w of written) {
        const file = w === UNKNOWN_FILE ? null : path.posix.normalize(w);
        if (seen.has(file) || (file !== null && ignoredTarget(file, root, data))) continue;
        seen.add(file);
        events.push({ type: 'write', file });
      }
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
  for (const m of String(output).slice(-MAX_OUTPUT).matchAll(spec.failedTest)) {
    const id = (m[1] ?? '').trim().slice(0, 300);
    if (id && !ids.includes(id)) ids.push(id);
  }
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
