/**
 * Which git commands does a source file run? For the guard in git-programs.test.mjs.
 *
 * The code starts git through lib/safe-git.mjs, mostly behind a small function of its own: `git(root, [...])`,
 * `git('log', ...)`, `attempt(...)`, `others('--ignored')`. This finds those functions by what they do and not by their
 * name: one that hands a parameter on to git is a way to git too, and its callers are read as well. A call whose command
 * cannot be told is an answer of its own (`command: null`), never left out.
 *
 *   gitCalls([{ file, text }], starters) -> [{ file, line, at, command, words }]
 *
 * `words` are the arguments as they stand in the source, with the lists of constants put in. Node standard library only.
 */
import { STARTS } from '../lib/safe-git.mjs';

/** The one question without a command: where git is installed. It reads no repository. */
const INSTALLED = '--exec-path';
/** The commands for a remote, each with what keeps it out of the submodules. One file may run them, and it asks about every setting first. */
const TO_A_REMOTE = { 'ls-remote': null, fetch: '--no-recurse-submodules', push: '--recurse-submodules=no' };
const ASKS_ABOUT_ALL = 'plugins/emberdoor-core/lib/reach-remote.mjs';

const BEFORE_REGEX = /(?:^|[(,=:[!&|?{};>+\-*%~^]|\b(?:return|typeof|case|in|of))\s*$/;

/** The text with the same length, where comments are blank and the inside of strings and patterns is `_`. `${...}` stays code. */
export function maskOf(text) {
  const out = [...text].length === text.length ? [...text] : text.split('');
  const hide = (from, to, by) => { for (let k = from; k < to; k += 1) if (out[k] !== '\n') out[k] = by; };
  const open = []; // the `{` of the templates and blocks we are in
  let i = 0;
  const template = () => {
    const from = i;
    while (i < text.length && text[i] !== '`' && !(text[i] === '$' && text[i + 1] === '{')) i += text[i] === '\\' ? 2 : 1;
    hide(from, i, '_');
    if (text[i] === '$') { out[i] = '_'; open.push('template'); i += 2; } else i += 1;
  };
  while (i < text.length) {
    const c = text[i];
    if (c === '/' && (text[i + 1] === '/' || text[i + 1] === '*')) {
      const end = text[i + 1] === '/' ? text.indexOf('\n', i) : text.indexOf('*/', i + 2) + 2;
      const to = end < (text[i + 1] === '/' ? 0 : 2) ? text.length : end;
      hide(i, to, ' ');
      i = to;
    } else if (c === '"' || c === "'") {
      const from = i += 1;
      while (i < text.length && text[i] !== c && text[i] !== '\n') i += text[i] === '\\' ? 2 : 1;
      hide(from, i, '_');
      i += 1;
    } else if (c === '`') { i += 1; template(); }
    else if (c === '/' && BEFORE_REGEX.test(out.slice(Math.max(0, i - 40), i).join(''))) {
      const from = i;
      let inClass = false;
      for (i += 1; i < text.length && text[i] !== '\n' && (inClass || text[i] !== '/'); i += text[i] === '\\' ? 2 : 1) inClass = text[i] === '[' || (inClass && text[i] !== ']');
      i += 1;
      hide(from, i, '_');
    } else {
      if (c === '{') open.push('block');
      i += 1;
      if (c === '}' && open.pop() === 'template') template();
    }
  }
  return out.join('');
}

/** The parts between the bracket at `at` and the one that closes it: `{ parts: [[from, to]], end }`. */
function partsAt(mask, at) {
  const parts = [];
  let depth = 0;
  let from = at + 1;
  for (let i = at; i < mask.length; i += 1) {
    if ('([{'.includes(mask[i])) depth += 1;
    else if (')]}'.includes(mask[i])) depth -= 1;
    if (depth === 0 || (depth === 1 && mask[i] === ',')) { parts.push([from, i]); from = i + 1; }
    if (depth === 0) return { parts: parts.filter(([a, b]) => mask.slice(a, b).trim()), end: i };
  }
  return { parts: [], end: mask.length };
}

const literal = (word) => /^(['"`])([^]*)\1$/.exec(word ?? '')?.[2] ?? null;

/** One source, with its lists of constants and its functions: where they stand, their parameters, how far they go. */
function sourceOf({ file, text }) {
  const mask = maskOf(text);
  const trimmed = ([a, b]) => text.slice(a, b).trim();
  const list = (at) => partsAt(mask, at).parts.map(trimmed);
  const constants = new Map([...mask.matchAll(/\bconst (\w+) = \[/g)].map((m) => [m[1], list(m.index + m[0].length - 1)]));
  const functions = [...mask.matchAll(/\b(?:function\s+(\w+)\s*|(?:const|let)\s+(\w+)\s*=\s*(?:async\s*)?)\(/g)].flatMap((m) => {
    const head = partsAt(mask, m.index + m[0].length - 1);
    const after = /^\s*(=>)?\s*(\{)?/.exec(mask.slice(head.end + 1));
    if (m[2] && !after[1]) return [];
    const start = head.end + 1 + after[0].length;
    let end = after[2] ? partsAt(mask, start - 1).end : start;
    if (!after[2]) for (let depth = 0; end < mask.length && depth >= 0 && !(depth === 0 && mask[end] === ';'); end += 1) depth += '([{'.includes(mask[end]) ? 1 : ')]}'.includes(mask[end]) ? -1 : 0;
    return [{ name: m[1] ?? m[2], start, end, parameters: head.parts.map((p) => trimmed(p).split(/\s*=/)[0]) }];
  });
  return { file, text, mask, constants, functions, list, trimmed };
}

/** The arguments of a call that are for git. `way` says where they stand; without it, where they usually do. */
function wordsOf(source, parts, way) {
  const args = parts.map(source.trimmed);
  const listAt = (k) => {
    if (args[k]?.startsWith('[')) return source.list(source.text.indexOf('[', parts[k][0]));
    return source.constants.get(args[k]) ?? (args[k] === undefined ? [] : [`...${args[k]}`]);
  };
  if (way) return [...way.prefix, ...(way.rest ? args.slice(way.index) : way.one ? [args[way.index]] : listAt(way.index)), ...way.suffix];
  if (args[0]?.startsWith('[')) return listAt(0);
  return args[1]?.startsWith('[') ? listAt(1) : args.slice(literal(args[0]) === null && !args[0]?.startsWith('...') ? 1 : 0);
}

const spread = (source, words) => words.flatMap((w) => source.constants.get(/^\.\.\.(\w+)$/.exec(w)?.[1]) ?? [w]);

/** The place of the command among the words: after the options of git itself. -1 when there is none. */
function commandAt(words) {
  for (let i = 0; i < words.length; i += 1) {
    if (!/^['"`]-/.test(words[i])) return i;
    if (/^-[Cc]$/.test(literal(words[i]))) i += 1;
  }
  return -1;
}

/** The function around `at` whose parameter goes to git here, as a way to git: callers give the rest of the words. */
function wayThrough(source, at, words) {
  const command = commandAt(words);
  for (const f of source.functions.filter((g) => g.start <= at && at < g.end).sort((a, b) => b.start - a.start)) {
    for (const [index, parameter] of f.parameters.entries()) {
      const name = parameter.replace('...', '');
      const place = words.findIndex((w, i) => w === `...${name}` || (i === command && w === name));
      if (place >= 0) return { name: f.name, index, rest: parameter.startsWith('...'), one: words[place] === name, prefix: words.slice(0, place), suffix: words.slice(place + 1) };
    }
  }
  return null;
}

/** All the calls of `source` that reach git by one of `ways`, and the further ways that they make. */
function callsIn(source, ways) {
  return [...ways].flatMap(([name, way]) => [...source.mask.matchAll(new RegExp(`(?<![\\w$])(?<!function\\s+)${name}\\(`, 'g'))].map((m) => {
    const words = spread(source, wordsOf(source, partsAt(source.mask, m.index + m[0].length - 1).parts, way));
    const place = commandAt(words);
    const command = words.length === 1 && literal(words[0]) === INSTALLED ? INSTALLED : literal(words[place]);
    return { file: source.file, line: source.text.slice(0, m.index).split('\n').length, at: m.index, command, words: words.slice(place + 1), through: wayThrough(source, m.index, words) };
  }));
}

const imports = (source, name) => new RegExp(`\\bimport\\s*\\{[^}]*\\b${name}\\b[^}]*\\}`).test(source.mask);
const exports = (source, name) => new RegExp(`\\bexport\\s+(?:const|function)\\s+${name}\\b`).test(source.mask);

/** Every call of git in `files`. `starters` are the functions of lib/safe-git.mjs: they take the folder, then the list. */
export function gitCalls(files, starters) {
  const sources = files.map(sourceOf);
  const ways = new Map(sources.map((s) => [s, new Map(starters.map((name) => [name, { index: 1, prefix: [], suffix: [] }]))]));
  const follow = () => {
    for (let more = true; more;) {
      more = false;
      for (const source of sources) {
        for (const { through } of callsIn(source, ways.get(source))) {
          if (!through || ways.get(source).has(through.name)) continue;
          for (const s of sources) if (s === source || (exports(source, through.name) && imports(s, through.name))) ways.get(s).set(through.name, through);
          more = true;
        }
      }
    }
  };
  follow();
  // `git` is also what a function gets from its caller, so that name counts in the files that do not define it too.
  for (const known of ways.values()) if (!known.has('git')) known.set('git', null);
  follow();
  return sources.flatMap((source) => callsIn(source, ways.get(source)).filter((c) => c.command !== null || !c.through).map(({ through, ...call }) => call));
}

/** The starters that are handed on under another name, or as a value: their calls could not be followed. */
export function renamed({ text }, starters) {
  const mask = maskOf(text).replace(/\b(?:import|export)\s*\{[^}]*\}/g, (all) => (/\bas\b/.test(all) ? all : ''));
  return starters.filter((name) => new RegExp(`(?<![\\w$])${name}\\b(?!\\()`).test(mask));
}

const ASKED_FOR = /^--(?:ext-diff|textconv|filters|show-signature|open-files-in-pager)|%G|%\(signature/;
const PATCH = /^(?:-[pucGSL]|-U\d*|--(?:patch|unified|binary|cc|dd|remerge-diff|patch-with-\w+))/;
const NO_PROGRAM = ['--no-ext-diff', '--no-textconv'];
const FORMAT = /^--(?:format|pretty|oneline)\b/;
const READS_SETTINGS = /^(?:-l|--list|--get(?:-\w+)*)$/;

/**
 * Why a call may start a program that the project names, or null. Which command can start what is the table of
 * lib/safe-git.mjs, which asks before it runs one of them. Here are the options that change what a command starts.
 */
export function startsProgram({ file, command, words }) {
  if (command === null) return 'the command cannot be told from the source';
  if (command === INSTALLED) return null;
  if (Object.hasOwn(TO_A_REMOTE, command) && file === ASKS_ABOUT_ALL) {
    const needed = TO_A_REMOTE[command];
    return needed === null || literal(words[0]) === needed ? null : `${command} can go into the submodules`;
  }
  if (!Object.hasOwn(STARTS, command)) return `${command} is not in the table of lib/safe-git.mjs`;
  const end = words.indexOf("'--'");
  const given = end < 0 ? words : words.slice(0, end);
  const said = given.map(literal).filter((w) => w !== null);
  const asked = said.find((w) => ASKED_FOR.test(w));
  if (asked) return `${asked} starts a program`;
  // A submodule has settings of its own, which nobody asks about.
  if (['status', 'diff'].includes(command) && !said.some((w) => /^--ignore-submodules=(?:dirty|all)$/.test(w))) return `${command} looks into the submodules`;
  if (command === 'worktree' && said[0] !== 'list') return 'only the list of the checkouts is read';
  if (command === 'remote' && said[0] !== 'get-url') return 'only the addresses of a remote are read';
  if (command === 'hash-object' && !said.includes('--no-filters')) return 'hash-object can start a filter';
  if (command === 'commit-tree' && said.some((w) => /^(?:-S|--gpg-sign)/.test(w))) return 'commit-tree signs, which starts a program';
  if (command === 'config' && !said.some((w) => READS_SETTINGS.test(w))) return 'config writes';
  if (command === 'symbolic-ref' && (given.filter((w) => !/^['"`]-/.test(w)).length !== 1 || said.some((w) => /^(?:-d|-m|--delete)$/.test(w)))) return 'symbolic-ref writes a name, which starts a hook';
  if (command === 'ls-files' && said.some((w) => /^(?:-\w*m\w*|--modified)$/.test(w))) return 'ls-files --modified reads the working tree';
  const ofCommit = command === 'log' || (command === 'show' && !said.some((w) => w.includes(':')));
  if (ofCommit && !said.some((w) => FORMAT.test(w))) return `${command} follows a format that the project can choose`;
  const patch = command === 'diff' || (command === 'show' && ofCommit) || (['log', 'diff-tree'].includes(command) && said.some((w) => PATCH.test(w)));
  const missing = patch ? NO_PROGRAM.filter((w) => !said.includes(w)) : [];
  return missing.length ? `${command} shows changes without ${missing.join(' ')}` : null;
}
