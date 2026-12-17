/**
 * Which verification command a parsed shell segment is, from data/stacks.json, the commands the
 * project declares and the checks its CI runs (ROADMAP M94). Pure; Node standard library only.
 */
import { tokenize, parse, commandName, toPosix } from './switchboard-write.mjs';
import { KINDS } from './stack-data.mjs';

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

export function unwrap(name, args, data) {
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

export function classify(seg, data, profiles, checks) {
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

export const RUN_PREFIX = new Set(['sudo', 'command', 'builtin', 'exec', 'nohup', 'time', 'env', 'doas']);
// Words that put a command under a condition, a loop, a negation or a group: whether it ran, and
// whether its failure reaches the line's exit status, is then not readable from the words alone.
export const COMPOUND = new Set(['!', 'if', 'then', 'else', 'elif', 'fi', 'while', 'until', 'do', 'done', 'for', 'case', 'esac', '{', '}', 'function', 'select', 'coproc']);

/** The word that names the command of a segment, and whether a compound word comes before it. */
export function headOf(ws) {
  let compound = false;
  for (const w of ws) {
    if (COMPOUND.has(w)) { compound = true; continue; }
    if (/^[A-Za-z_]\w*=/.test(w) || RUN_PREFIX.has(commandName(w)) || /^\d*[<>]/.test(w)) continue;
    return { raw: w, compound };
  }
  return { raw: '', compound };
}
