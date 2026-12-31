/**
 * Which verification command a parsed shell segment is, and whether it was told not to verify
 * (ROADMAP M94): from the commands the project declares, the checks its CI runs, and
 * data/stacks.json. Reads the disk only through `ctx.places` (is this tool the project's own?).
 *
 *   classify(seg, ctx)         {kind, runner, stack, flaw} or null when it is no check we know
 *   setsProgram / optionFlaw   what its options and its environment do to it
 *
 * `flaw`: null | 'neutral' (told to skip, list, dry-run or ignore failures) | 'may-skip' (allowed
 * to run nothing: only its output can show that it ran) | 'rewired' (something else may run under
 * that name). Options are matched by a general pattern first and a table per tool second, because
 * no list names every tool; the run's own output is read as well (lib/run-output.mjs).
 *
 * Every pattern runs on at most MAX_WORD characters of a word. Node standard library only.
 */
import { tokenize, parse, commandName, toPosix, isAbsolute } from './switchboard-write.mjs';
import { KINDS, loadStacks } from './stack-data.mjs';
import { expandPath } from './project-paths.mjs';

const MAX_WORD = 300;
const isOptionToken = (t) => t.startsWith('-');
/**
 * The tool a word names: `npm.cmd` and `gradlew.bat` are npm and gradlew on Windows, and
 * `Godot_v4.3-stable_linux.x86_64` is godot (`programNames` in data/stacks.json).
 */
export function toolName(w) {
  const name = commandName(w).replace(/\.(?:cmd|bat|ps1)$/, '');
  if (!name || name.length > MAX_WORD) return name;
  return loadStacks().programNames_.find(([, re]) => re.test(name))?.[0] ?? name;
}

/* ------------------------------------------------------------------ matching */

/** Does `[name, ...args]` match a compiled pattern? See the `_` note in data/stacks.json. */
function matches(pattern, name, args) {
  if (pattern.name !== name) return false;
  return matchesOperands(pattern, args, args.filter((a) => !isOptionToken(a)));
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
  let out = tokens;
  for (let depth = 0; depth < 4; depth += 1) {
    const head = commandName(out[0] ?? '');
    let i = 1;
    if (head === 'timeout' || head === 'gtimeout') {
      while (i < out.length && isOptionToken(out[i])) i += /^(?:-s|-k|--signal|--kill-after)$/.test(out[i]) ? 2 : 1;
      out = out.slice(i + 1); // the duration
    } else if (head === 'nice' || head === 'ionice' || head === 'stdbuf' || head === 'caffeinate' || head === 'chronic') {
      while (i < out.length && isOptionToken(out[i])) i += /^(?:-n|--adjustment|-c|-p)$/.test(out[i]) ? 2 : 1;
      out = out.slice(i);
    } else if (/^(?:python[\d.]*|py)$/.test(head)) {
      // `python -W error -m pytest`: the interpreter's own options come before `-m`.
      while (i < out.length && /^-(?:[WX]|[BbdEIOPqRsSuvx]{1,8})/.test(out[i])) i += /^-[WX]$/.test(out[i]) ? 2 : 1;
      return i > 1 && out[i] === '-m' ? [out[0], ...out.slice(i)] : out;
    } else break;
  }
  return out;
}

/** The command a wrapper runs: `npx jest`, `poetry run pytest`, `yarn workspace web test`. */
export function unwrap(name, args, data) {
  let tokens = stripRunners([name, ...args]);
  // `yarn workspace web test` is `yarn test` in one workspace.
  if (toolName(tokens[0] ?? '') === 'yarn' && tokens[1] === 'workspace' && tokens.length > 3) tokens = [tokens[0], ...tokens.slice(3)];
  for (let depth = 0; depth < 3; depth += 1) {
    // `yarn test` is a command of its own; `yarn jest` runs jest.
    const tool = toolName(tokens[0] ?? ''); // once: a word can be 200,000 characters long
    const own = depth === 0 ? withoutValued(tool, tokens.slice(1), data) : [];
    if (depth === 0 && data.patterns.some((p) => matches(p, tool, own))) break;
    const w = data.wrappers.find((wr) => wr.every((t, i) => (i === 0 ? tool === t : t === '<arg>' ? tokens[i] !== undefined && !isOptionToken(tokens[i]) : (tokens[i] ?? '').toLowerCase() === t)));
    if (!w) break;
    tokens = tokens.slice(w.length);
    // A wrapper's own options come before the command it runs: `npx --yes jest`, `npm exec -- jest`.
    while (tokens.length && isOptionToken(tokens[0])) tokens = tokens.slice(1);
    tokens = stripRunners(tokens);
  }
  return tokens.length ? [toolName(tokens[0]), tokens.slice(1), tokens[0]] : ['', [], ''];
}

/* ------------------------------------------------------------------ options and environment */

const OFF = /^(?:false|0|no|off)$/i;

/** What one tool's options do to the run. `own`: the table of that tool applies too. */
export function optionFlaw(name, args, data, { own = true } = {}) {
  const n = data.neutral_ ?? {};
  const table = own ? n.by[name] ?? [] : [];
  let flaw = null;
  let forwarded = false;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--') { forwarded = true; continue; }
    const word = args[i].slice(0, MAX_WORD);
    const eq = isOptionToken(word) ? word.indexOf('=') : -1;
    const key = eq < 0 ? word : word.slice(0, eq);
    const value = eq < 0 ? null : word.slice(eq + 1);
    const next = args[i + 1] === undefined ? '' : args[i + 1].slice(0, MAX_WORD);
    if (isOptionToken(word) && !(value !== null && OFF.test(value))) {
      if (n.any.has(key) || n.any.has(word) || n.patterns.some((re) => re.test(key))) return 'neutral';
      if (n.maySkip.has(key)) flaw = 'may-skip';
    }
    // A filter that can match no test: `-run ^$`, `-Dtest=None`.
    if (n.filterOption.test(key) && n.filterNothing.test(value ?? next)) return 'neutral';
    // What follows `--` is for the program the tool runs: only the general rules speak of it.
    if (forwarded) continue;
    for (const entry of table) {
      if (entry.text !== undefined ? entry.text === key && !(value !== null && OFF.test(value))
        : entry.pair ? entry.pair[0] === key && next === entry.pair[1]
          : entry.re ? entry.re.test(word)
            : entry.option.some((o) => (key === o && entry.value.test(value ?? next)) || (o.length === 2 && word.startsWith(o) && word.length > 2 && entry.value.test(word.slice(2))))) return 'neutral';
    }
  }
  return flaw;
}

/** Is this directory one where tools are installed, or one the project keeps its own tools in? */
function toolPlace(dir, { data, places, cwd }) {
  const full = expandPath(dir, { cwd: cwd ?? places?.root });
  if (full === null) return false;
  const abs = isAbsolute(full) ? full : null;
  if (abs && data.environment_.toolDirs.some((re) => re.test(`${abs.replace(/\/{1,64}$/, '')}/`))) return true;
  const at = places?.root ? places.place(full, cwd, { directory: true }) : null;
  const rel = at ? (at.inside ? at.rel : null) : abs ? null : full.replace(/^\.\//, '');
  return rel !== null && /(?:^|\/)(?:node_modules\/\.bin|vendor\/bin|\.?venv\/(?:bin|scripts)|addons\/gdunit4)$|^bin$/i.test(rel);
}

/** `PATH=…` that adds only places where tools are installed, or the project's own, changes no meaning. */
function knownPath(value, ctx) {
  const entries = value.slice(0, 8000).split(/;|:(?![\\/])/);
  return entries.every((e) => !e || /^(?:\$PATH|\$\{PATH\}|\$env:PATH|%PATH%)$/i.test(e) || toolPlace(e, ctx));
}

/**
 * What the variables set for a command do to it.
 * @param {Array<[string, string]>} variables  name and value, in order
 */
export function environmentFlaw(variables, words, name, ctx) {
  const env = ctx.data.environment_;
  let flaw = null;
  for (const [variable, value] of variables) {
    if (/^path$/i.test(variable)) { if (!knownPath(value, ctx)) return 'rewired'; continue; }
    if (env.program.has(variable)) return 'rewired';
    const option = /^npm_config_(\w{1,80})$/i.exec(variable);
    const tool = env.optionVariables[variable];
    // A variable that holds options is read as the options it holds; so is one the command names.
    if (!option && !tool && !env.optionName.test(variable) && !words.some((w) => w === `$${variable}` || w === `\${${variable}}`)) continue;
    let held = option ? [`--${option[1].toLowerCase().replace(/_/g, '-')}=${value}`] : value.slice(0, 4000).split(/\s+/).filter(Boolean).slice(0, 200);
    // MAKEFLAGS=n: make reads a first word without a dash as a bundle of short options.
    if (tool === 'make' && /^[A-Za-z]{1,20}$/.test(held[0] ?? '')) held = [`-${held[0]}`, ...held.slice(1)];
    // A name that only looks like options (TEST_FLAGS) is read with the rules for every tool, not with this tool's table.
    const f = optionFlaw(option ? 'npm' : tool ?? name, held, ctx.data, { own: Boolean(option || tool) });
    if (f === 'neutral') return f;
    flaw = flaw ?? f;
  }
  return flaw;
}

/* ------------------------------------------------------------------ classification */

/**
 * A recognised name proves nothing when the word is a path to somewhere else: `/x/fake/jest`.
 * A bare name, `./name`, the places a project keeps its own tools, by any spelling of their path,
 * and the directories tools are installed in are taken as the tool.
 */
function trusted(raw, ctx) {
  const w = toPosix(String(raw ?? '').slice(0, 4096));
  if (!w.includes('/') || /^(?:\.\/)?(?:(?:node_modules\/\.bin|vendor\/bin|bin|\.?venv\/(?:bin|Scripts))\/)?[\w.@+-]+$/.test(w)) return true;
  const full = expandPath(w, { cwd: ctx.cwd ?? ctx.places?.root });
  if (full === null || !(isAbsolute(full) || ctx.places?.root)) return false;
  const cut = full.lastIndexOf('/');
  if (ctx.places?.root) {
    const at = ctx.places.place(full, ctx.cwd);
    if (at.inside && at.rel !== null && !at.rel.includes('/')) return true;
  }
  return toolPlace(full.slice(0, cut) || '/', ctx);
}
const samePath = (a, b) => toPosix(String(a ?? '')).replace(/^\.\//, '') === toPosix(String(b ?? '')).replace(/^\.\//, '');

/** The declared commands as segments; one made of several commands is matched as a whole line (shell-run). */
function declared(configured) {
  const { segments } = tokenize(String(configured));
  return segments.length === 1 ? segments[0] : null;
}

const worst = (...flaws) => flaws.find((f) => f === 'rewired') ?? flaws.find((f) => f === 'neutral') ?? flaws.find(Boolean) ?? null;

/**
 * @param {{name, args, raw}} seg  a parsed segment
 * @param {{data, profiles, checks, places, cwd}} ctx
 */
export function classify(seg, ctx) {
  const { data, profiles, checks } = ctx;
  if (!seg.name) return null;
  for (const kind of KINDS) {
    for (const configured of profiles?.[kind] ?? []) {
      const ws = declared(configured);
      const c = ws ? parse(ws) : null;
      // A declared command is matched on the word as written, not on its basename. Its own options
      // are the person's choice; the ones added to it are judged.
      if (c?.name && samePath(headOf(ws).raw, seg.raw) && c.args.every((a, i) => seg.args[i] === a)) return { kind, runner: runnerOf(seg, data), stack: null, flaw: optionFlaw(seg.name, seg.args.slice(c.args.length), data) };
    }
  }
  // A step of the CI is that command: with no arguments of its own it takes none (`ninja -t clean` is not `ninja`).
  const own = (checks ?? []).find((c) => samePath(c.raw ?? c.name, seg.raw) && (c.args.length ? c.args.every((x, i) => seg.args[i] === x) : !seg.args.length));
  if (own) return { kind: own.kind, runner: null, stack: null, flaw: optionFlaw(seg.name, seg.args.slice(own.args.length), data) };
  const direct = withoutValued(seg.name, seg.args, data);
  const [name, rest, inner] = unwrap(seg.name, seg.args, data);
  const args = withoutValued(name, rest, data);
  const hit = data.patterns.find((p) => matches(p, seg.name, direct)) ?? data.patterns.find((p) => matches(p, name, args));
  if (!hit) return null;
  if (!trusted(seg.raw, ctx) || (name !== seg.name && !trusted(inner, ctx))) return null;
  return { kind: hit.kind, runner: hit.runner, stack: hit.stack, flaw: worst(optionFlaw(seg.name, seg.args, data), name === seg.name ? null : optionFlaw(name, rest, data)) };
}

function runnerOf(seg, data) {
  const [name, args] = unwrap(seg.name, seg.args, data);
  return data.patterns.find((p) => p.runner && (matches(p, seg.name, seg.args) || matches(p, name, args)))?.runner ?? null;
}

/* ------------------------------------------------------------------ words of a segment */

export const RUN_PREFIX = new Set(['sudo', 'command', 'builtin', 'exec', 'nohup', 'time', 'env', 'doas']);
// Words that put a command under a condition, a loop, a negation or a group: whether it ran, and
// whether its failure reaches the line's exit status, is then not readable from the words alone.
export const COMPOUND = new Set(['!', 'if', 'then', 'else', 'elif', 'fi', 'while', 'until', 'do', 'done', 'for', 'case', 'esac', '{', '}', 'function', 'select', 'coproc']);

/** `NAME=value` at the start of a word, as [name, value]; null when the word is something else. */
export function assignment(w) {
  const eq = w.indexOf('=');
  return eq > 0 && eq <= 200 && /^[A-Za-z_]\w*$/.test(w.slice(0, eq)) ? [w.slice(0, eq), w.slice(eq + 1)] : null;
}

/** The word that names the command of a segment, what is set before it, and whether a compound word comes first. */
export function headOf(ws) {
  let compound = false;
  let replaces = false; // `exec cmd`: the shell ends with it
  const variables = [];
  for (const w of ws) {
    if (COMPOUND.has(w)) { compound = true; continue; }
    const set = assignment(w);
    if (set) { variables.push(set); continue; }
    if (RUN_PREFIX.has(commandName(w))) { replaces = replaces || commandName(w) === 'exec'; continue; }
    if (/^\d*[<>]/.test(w)) continue;
    return { raw: w, compound, variables, replaces };
  }
  return { raw: '', compound, variables, replaces };
}
