/**
 * Folders declared as real personal data are not read into the conversation (ROADMAP M132, REQ-CONS-IND-011).
 * Node standard library only.
 *
 *   protectedSets(policy)              [{ root, globs }]  industry.protectedDataPaths of every governing folder
 *   protectedFile(file, sets)          the declared path the file is under, or null
 *   protectedUnder(dir, sets)          a declared path that has a file below `dir`, or null
 *   protectedInCommand({ texts, cwd, sets })   { declared, name, untold } or null; `untold`: the word, when its name is
 *                                      not known before the command runs
 *   readReason(...)                    the refusal
 *
 * WHAT IT SEES. The files the Read and Grep tools open, and the files a shell command names, by name, by glob, or
 * as a folder that a search reads through. WHAT IT DOES NOT. A program that opens a file by itself, a file
 * mentioned with @ in the prompt, and an MCP server: the page of limits says so.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { globToRegExp, matchFiles } from './check-kinds.mjs';
import { baseName, commandsOf, programAt } from './command-words.mjs';
import { config } from './emberdoor.mjs';
import { step, stepDisk } from './judge-budget.mjs';
import { gitPrints } from './protected-git.mjs';
import { gitParts, toPosix } from './switchboard-write.mjs';
import { readPlain } from './safe-write.mjs';
import { stateBases } from './state-folders.mjs';
import { fold, isOpen, partsOf, patternsOf, reaches } from './word-places.mjs';
import { shown } from './write-rules.mjs';

const WILD = /[*?{[]/;
const posix = (p) => p.replace(/\\/g, '/');

/** A folder stands for all that is in it; `./` and a final `/` change nothing. */
function globsOf(declared) {
  const g = posix(declared).replace(/^\.\//, '').replace(/\/+$/, '');
  return g.endsWith('/**') || g === '**' ? [g.replace(/\/\*\*$/, ''), g] : [g, `${g}/**`];
}
const compile = (declared) => ({ declared, globs: globsOf(declared), tests: globsOf(declared).map((g) => globToRegExp(fold(g))) });

/**
 * The list of a configuration that is not JSON, for example one cut short while it was written: every setting of such a
 * file is ignored, and this one must not be. The folders are taken from its text, up to where it ends.
 */
function fromBrokenFile(root) {
  const out = [];
  for (const base of stateBases(root)) {
    let text;
    try { text = readPlain(path.join(base, 'config.json')); JSON.parse(text.replace(/^\uFEFF/, '')); } catch {
      const list = /"protectedDataPaths"\s*:\s*(\[[^\]]*|"(?:[^"\\]|\\.)*")/.exec(text ?? '')?.[1] ?? '';
      out.push(...[...list.matchAll(/"((?:[^"\\]|\\.)+)"/g)].map((m) => m[1].replace(/\\(.)/g, '$1')));
    }
  }
  return out;
}
const declaredPaths = (root) => { const named = config(root).industry?.protectedDataPaths ?? []; return named.length ? named : fromBrokenFile(root); };

export function protectedSets(policy) {
  return policy.chain.map((root) => ({ root, paths: declaredPaths(root).map(compile) })).filter((s) => s.paths.length);
}

/** The path as given and the one the disk opens, so that a link does not lead around the rule. */
function spellings(file) {
  stepDisk();
  const out = [path.resolve(file)];
  try { out.push(fs.realpathSync(file)); } catch { /* not there yet, or not readable: the name is judged */ }
  return [...new Set(out)];
}
const realRoot = (root) => { try { return fs.realpathSync(root); } catch { return root; } };

function within(root, file) {
  const rel = path.relative(root, file);
  return rel === '' ? '.' : rel.startsWith('..') || path.isAbsolute(rel) ? null : posix(rel);
}

export function protectedFile(file, sets) {
  for (const { root, paths } of sets) {
    for (const f of spellings(file)) {
      for (const base of new Set([root, realRoot(root)])) {
        const rel = within(base, f);
        const hit = rel && paths.find((p) => p.tests.some((t) => t.test(fold(rel))));
        if (hit) return hit.declared;
        // A declared absolute path, for data kept outside the project.
        const absolute = paths.find((p) => path.isAbsolute(p.declared) && p.tests.some((t) => t.test(fold(posix(f)))));
        if (absolute) return absolute.declared;
      }
    }
  }
  return null;
}

/** The files of a declared path, null among them when there are too many to list. Read once for each judgement. */
function filesOf(root, p) {
  p.read ??= new Map();
  if (!p.read.has(root)) { stepDisk(); p.read.set(root, p.globs.flatMap((g) => { const m = matchFiles(root, g); return m.overflow ? [null] : m.files; })); }
  const files = p.read.get(root);
  step(files.length);
  return files;
}
/** The fixed beginning of a declared path, up to its first wildcard, as parts. */
const fixedParts = (p) => { const all = p.globs[0].split('/').filter(Boolean); const wild = all.findIndex((s) => WILD.test(s)); return wild === -1 ? all : all.slice(0, wild); };
/** The names of a declared path for lib/word-places.mjs: its files and the folders above them. */
function placesOf(root, p) {
  p.places ??= new Map();
  if (!p.places.has(root)) {
    const files = path.isAbsolute(p.declared) ? [null] : filesOf(root, p);
    const open = files.includes(null);
    const names = new Set();
    for (const f of open ? [fixedParts(p).join('/')] : files) { const parts = partsOf(f); step(parts.length); parts.forEach((_, i) => names.add(parts.slice(0, i + 1).join('/'))); }
    p.places.set(root, { names: [...names], open });
  }
  return p.places.get(root);
}
/** Is there a declared file below `dir`, with a name that `accepts` takes? A tree too large to walk counts as yes: the caller cannot tell. */
export function protectedUnder(dir, sets, accepts = () => true) {
  const top = realRoot(path.resolve(dir));
  for (const { root, paths } of sets) {
    const base = realRoot(root);
    for (const p of paths) {
      if (path.isAbsolute(p.declared)) { if (within(top, p.declared)) return p.declared; continue; }
      const prefix = path.join(base, ...fixedParts(p));
      if (within(top, prefix) === null && within(prefix, top) === null) continue;
      if (filesOf(base, p).some((f) => f === null || (accepts(f) && within(top, path.join(base, f)) !== null))) return p.declared;
    }
  }
  return null;
}

/** Programs that show names, sizes or dates and no content. */
const NO_CONTENT = new Set(['ls', 'stat', 'test', '[', '[[', 'du', 'mkdir', 'touch', 'chmod', 'chown', 'rm', 'rmdir', 'tree', 'realpath', 'readlink', 'dirname', 'basename', 'cd', 'pushd', 'shasum', 'sha256sum', 'md5sum', 'cksum', 'wc', 'echo', 'printf', 'export', 'gitleaks']);
const GIT_NO_CONTENT = new Set(['check-ignore', 'status', 'rm', 'ls-files', 'init']);
/** Programs that read every file below a folder, and whether they do it only with an option. */
const SEARCHES = { rg: true, ag: true, ack: true, grep: /^-[a-zA-Z]*[rR]|^--(?:dereference-)?recursive/, egrep: /^-[a-zA-Z]*[rR]/, zgrep: /^-[a-zA-Z]*[rR]/, tar: true, zip: true, rsync: true, scp: true, cp: /^-[a-zA-Z]*[rRa]|^--(?:recursive|archive)/, mv: true, ditto: true };
/** The last name is where the files go. */
const COPIES = new Set(['cp', 'mv', 'rsync', 'scp', 'ditto']);
const ONLY_NAMES_SHOWN = /^(?:-[nrRiwEFhHsoqx]*[lLc][nrRiwEFhHsoqx]*|--files(?:-with(?:out)?-match(?:es)?)?|--count|--count-matches|--type-list)$/;

const home = (w) => (w === '~' || w.startsWith('~/') ? path.join(os.homedir(), w.slice(1)) : w);
/** The file names a word can hold: itself, after `=`, `@` or `:` (git show HEAD:file, curl -F x=@file), after `-I`. */
function candidates(word) {
  const cut = (w, sign) => (w.includes(sign) ? [w.slice(w.indexOf(sign) + 1)] : []);
  const first = [word, ...cut(word, '='), ...cut(word, ':'), ...(/^-[A-Za-z]./.test(word) ? [word.slice(2)] : [])];
  return [...new Set(first.flatMap((w) => [w, w.replace(/^[@<]/, '')]))].filter(Boolean);
}

/** No system opens a longer name. */
const LONGEST = 4096;
/** The declared path a word can name: { declared, untold }, or null. */
function wordHit(word, cwd, sets) {
  for (const c of candidates(word)) {
    step(c.length);
    if (c.length > LONGEST) continue;
    // As it is written, first: a file can have a `[` in its name, and all that is below a declared folder is declared.
    const hit = protectedFile(path.resolve(cwd, home(c)), sets);
    if (hit) return { declared: hit };
    if (!isOpen(c)) continue;
    for (const pattern of patternsOf(home(c), cwd)) for (const { root, paths } of sets) for (const p of paths) {
      const base = realRoot(root);
      const places = placesOf(base, p);
      if ((path.isAbsolute(p.declared) ? [''] : [...new Set([root, base])]).some((r) => reaches(pattern, partsOf(r), places))) return { declared: p.declared, ...(pattern.unknown && { untold: c }) };
    }
  }
  return null;
}

/** The fixed beginning of each declared path, when it is long enough to look for in a program's text. */
const prefixes = (sets) => sets.flatMap((s) => s.paths.map((p) => ({ declared: p.declared, start: p.globs[0].split(WILD)[0].replace(/\/$/, '') }))).filter((p) => p.start.includes('/') || p.start.length >= 6);
const LEAVES_OUT = (w) => /^!|^-not$|^--(?:exclude|ignore|glob=!)/.test(w) || w.startsWith(':!') || w.startsWith(':(exclude)');
/** The declared paths a search does not leave out by name. */
const searched = (words, sets) => (words.some(LEAVES_OUT) ? sets.map((s) => ({ ...s, paths: s.paths.filter((p) => !words.some((w) => w.includes(p.globs[0].split(WILD)[0].replace(/\/$/, '').split('/').pop() || p.declared))) })).filter((s) => s.paths.length) : sets);

export function protectedInCommand({ texts, cwd, sets }) {
  if (!sets.length) return null;
  const starts = prefixes(sets);
  for (const text of texts) {
    let here = cwd;
    const commands = commandsOf(text);
    for (const { words: list, reads } of commands) {
      step(list.length + reads.length);
      const words = list.slice(programAt(list)).map((w) => w.text);
      const name = baseName(words[0] ?? '');
      if ((name === 'cd' || name === 'pushd') && words[1]) { step(here.length); here = path.resolve(here, home(words[1])); continue; }
      const read = reads.map((r) => wordHit(r, here, sets)).find(Boolean);
      if (read) return { ...read, name };
      const { args, at } = name === 'git' ? gitCall(words.slice(1), here) : { args: words.slice(1), at: here };
      if (NO_CONTENT.has(name) || (name === 'git' && args.some((a) => GIT_NO_CONTENT.has(a)))) continue;
      if (LISTS.has(name) && LISTS.get(name)(args) && !args.some((a) => STARTS.test(a))) continue; // names, no content
      // `git -C data show HEAD:data/a.csv`: a path after a commit starts at the top of the repository.
      const hit = args.map((w) => wordHit(w, at, sets) ?? (at === here ? null : wordHit(w, here, sets))).find(Boolean);
      if (hit) return { ...hit, name };
      const inText = list.filter((w) => w.quoted && /[\s(]/.test(w.text)).flatMap((w) => { step(w.text.length * starts.length); return starts.filter((p) => w.text.includes(p.start)); })[0];
      if (inText && !['git', 'gh'].includes(name)) return { declared: inText.declared, name };
      const through = searchesThrough(name, args, at, sets) ?? (name === 'git' ? gitPrints(args, at, (file) => protectedFile(file, sets)) : null);
      if (through) return { declared: through, name };
    }
    const handed = handedOn(commands, cwd, sets);
    if (handed) return handed;
  }
  return null;
}

/** A call of git without the options that stand before its subcommand, and the folder it runs in. */
function gitCall(words, cwd) {
  const { sub, rest, cwd: at } = gitParts(words.map((w, i) => (words[i - 1] === '-C' ? home(w) : w)), { cwd: toPosix(cwd) });
  return { args: [sub, ...rest], at: path.resolve(cwd, at ?? cwd) };
}

const STARTS = /^(?:-(?:exec|execdir|ok|okdir|x|X)|--exec(?:-batch)?)$/;
const FEEDS = new Set(['xargs', 'gxargs', 'parallel']);
const GIVEN = /^\s+$|\s$|\$\{?\w/;
/** A search that prints names, and a program of the same line that opens the names it is given: `find … | xargs head`. */
function handedOn(read, cwd, sets) {
  const commands = read.map(({ words }) => { const w = words.slice(programAt(words)).map((x) => x.text); return { name: baseName(w[0] ?? ''), args: w.slice(1) }; });
  const opens = commands.some(({ name, args }) => {
    if (FEEDS.has(name)) { const inner = args.findIndex((a, i) => !a.startsWith('-') && !/^-[nPLIsdE]$/.test(args[i - 1] ?? '')); return inner !== -1 && !NO_CONTENT.has(baseName(args[inner])); }
    return !NO_CONTENT.has(name) && !LISTS.has(name) && !['read', 'for', 'git'].includes(name) && !/^\w+=/.test(name) && args.some((a) => GIVEN.test(a));
  });
  if (!opens) return null;
  let here = cwd;
  for (const { name, args } of commands) {
    step(args.length);
    if ((name === 'cd' || name === 'pushd') && args[0]) { step(here.length); here = path.resolve(here, home(args[0])); continue; }
    if (!(LISTS.has(name) && LISTS.get(name)(args))) continue;
    const wanted = args.filter((_, i) => /^-i?name$/.test(args[i - 1] ?? '')).map((g) => { try { return globToRegExp(fold(g)); } catch { return null; } });
    const accepts = (f) => !wanted.length || wanted.some((re) => !re || re.test(fold(f.split('/').at(-1))));
    const folders = args.filter((a, i) => !a.startsWith('-') && !/^-/.test(args[i - 1] ?? '')).map((a) => path.resolve(here, home(a))).filter(isFolder);
    const declared = (folders.length ? folders : [here]).map((dir) => protectedUnder(dir, searched(args, sets), accepts)).find(Boolean);
    if (declared) return { declared, name };
  }
  return null;
}
const lists = (a) => a.some((x) => ONLY_NAMES_SHOWN.test(x));
const LISTS = new Map([['find', () => true], ['gfind', () => true], ['fd', () => true], ['fdfind', () => true], ['rg', lists], ['grep', lists], ['ag', lists], ['git', (a) => a[0] === 'ls-files']]);

const isFolder = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
function searchesThrough(name, args, cwd, sets) {
  const finds = name === 'find' && args.some((a) => STARTS.test(a));
  const rule = finds || (name === 'git' && args[0] === 'grep') ? true : SEARCHES[name];
  if (!rule || (rule !== true && !args.some((a) => rule.test(a)))) return null;
  if (!finds && args.some((a) => ONLY_NAMES_SHOWN.test(a))) return null;
  const plain = args.filter((a) => !a.startsWith('-'));
  const words = COPIES.has(name) ? plain.slice(0, -1) : plain;
  const folders = words.map((a) => path.resolve(cwd, home(a))).filter(isFolder);
  // One word is the text to look for, so the search runs where the shell is. More than one, and none is a folder:
  // they name files, which were judged by name, or a folder that is not there.
  const places = folders.length ? folders : COPIES.has(name) || words.length > (name === 'git' ? 2 : 1) ? [] : [cwd];
  return places.map((dir) => protectedUnder(dir, searched(args, sets))).find(Boolean) ?? null;
}

export const GATE = 'protected-data-path';
export function readReason(declared, what, untold = null) {
  const head = untold
    ? `Emberdoor gate \`${GATE}\` refused this shell command: the name \`${shown(untold)}\` cannot be told before it runs, and it can be a file of \`${shown(declared)}\`, which is declared as real personal data in \`industry.protectedDataPaths\`.\nIf you mean another file, write its name out in full in the command.\n`
    : `Emberdoor gate \`${GATE}\` kept ${what} out of the conversation: \`${shown(declared)}\` is declared as real personal data in \`industry.protectedDataPaths\`.\n`;
  return head +
    'Work on synthetic or de-identified records instead: a fixture with the same fields and made-up values, or the structure only (column names, counts), which the person can paste.\n' +
    'To search the rest of the project, leave the folder out, for example `rg --glob \'!<folder>/**\'`. Only a person changes the list; this rule has no override.';
}
