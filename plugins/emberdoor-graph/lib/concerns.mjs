/**
 * Which places could hold an import of one file that the graph has no edge for. An empty answer is given only with
 * this list: a list of ways to load a file never ends, so what is looked for here is the name of the file itself, in
 * the text of every source file, where the graph followed nothing.
 */
import path from 'node:path';
import fs from 'node:fs';
import { readers } from './extract.mjs';
import { otherDecision } from './records.mjs';
import { findFile, join, upwards } from './resolve.mjs';

const LANGUAGES = JSON.parse(fs.readFileSync(new URL('../data/languages.json', import.meta.url), 'utf8'));
export const ext = (p) => path.posix.extname(p).toLowerCase();
const language = (p) => ({ '.py': 'python', '.pyi': 'python', '.pyx': 'python', '.ipynb': 'python', '.java': 'java', '.kt': 'java', '.kts': 'java', '.scala': 'java', '.groovy': 'java' })[ext(p)] ?? 'other';
const IMPORTS = new Set(['js-imports', 'python-imports', 'java-imports']);
/** Passed over without hiding an importer: installed packages, a link whose target is read in its own place, a socket. */
export const HARMLESS = new Set(['builtin-excluded', 'symlink', 'special']);
const mayImport = (from, to) => ext(from) === ext(to) || (LANGUAGES.importedFrom[ext(to)] ?? LANGUAGES.importedFrom['*']).includes(ext(from));

const endsWith = (whole, tail) => tail.length > 0 && tail.length <= whole.length && tail.every((p, i) => p === whole[whole.length - tail.length + i]);

/** The names a file answers to: its path without the ending and, for the main file of a folder, the folder. */
function namesOf(file) {
  const plain = file.replace(/(?<=[^/])(?:\.d)?\.[^./]+$/, '');
  const stem = path.posix.basename(plain);
  const paths = [plain.split('/')];
  if (/^(?:index|main|mod|__init__)$/.test(stem) && plain.includes('/')) paths.push(path.posix.dirname(plain).split('/'));
  if (stem.startsWith('_') && stem !== '__init__') paths.push([...plain.split('/').slice(0, -1), stem.slice(1)]); // a Sass partial
  return { file, name: path.posix.basename(file), paths, stems: [...new Set(paths.map((p) => p.at(-1)))] };
}

/** Could the path `text`, written in `from`, be `target`? Not when it is the path of another file of the tree. */
function samePath(text, from, target, files, quoted) {
  const s = text.split('!').at(-1).replace(/[?#].*$/, '').replace(/[:.]+\d*$/, '').replace(/\/$/, '');
  if (!s) return false;
  const last = (p, names) => names.some((n) => n.toLowerCase() === p.toLowerCase());
  const lasts = [target.name, target.name.replace(/\.[^.]+$/, '.js'), ...target.stems];
  if (/^\.{1,2}(?:\/|$)/.test(s)) {
    const base = join(path.posix.dirname(from), s);
    const hit = base === null ? null : findFile(from, base, files);
    return hit === null ? base !== null && last(path.posix.basename(base), lasts) : hit === target.file;
  }
  const parts = s.split('/').filter(Boolean);
  if (parts.length < 2) return last(parts[0] ?? '', quoted === 'bare' ? lasts : [target.name]);
  const rooted = join('.', s);
  if (rooted !== null && files.has(rooted)) return rooted === target.file;
  // The first part may be an alias or a package: the others have to be the end of the target's path.
  const tail = parts.slice(1);
  return [...target.paths, target.file.split('/')].some((p) => endsWith(p.map((x) => x.toLowerCase()), tail.map((x) => x.toLowerCase())));
}

/** Could the dotted name `text` be the module or class of `target`, or something in it? */
function sameModule(text, target, bare) {
  const parts = text.split('.').filter(Boolean);
  for (let n = parts.length; n >= 1; n -= 1) if ((n > 1 || bare) && target.paths.some((p) => endsWith(p, parts.slice(0, n)))) return true;
  return false;
}

/** Could an import the graph did not follow be `target`? A name computed from nothing says nothing, and is not listed. */
function openImport(o, target) {
  if (o.files) return o.files.includes(target.file);
  if (o.owner !== undefined) return o.owner === '.' || target.file.startsWith(`${o.owner}/`);
  if (o.folder) {
    const folder = /^\.{1,2}\//.test(o.folder) ? join(path.posix.dirname(o.path), o.folder) : null;
    if (folder !== null) return folder === '.' ? !target.file.includes('/') : target.file.startsWith(`${folder}/`);
    return endsWith(path.posix.dirname(target.file).split('/'), o.folder.split('/').filter(Boolean).slice(1));
  }
  if (o.python && language(target.file) === 'python') {
    const { module, names, unread } = o.python;
    if (unread) return false; // the text says it better
    const steps = module.split('.').filter(Boolean);
    const asked = [...steps.map((_, i) => steps.slice(0, i + 1)), ...(names ?? []).map((n) => [...steps, n])];
    return asked.some((a) => target.paths.some((p) => endsWith(p, a)));
  }
  if (o.java && language(target.file) === 'java' && o.java.name) {
    const parts = o.java.name.replace(/\.\*$/, '').split('.');
    const folder = path.posix.dirname(target.file).split('/');
    return target.stems.includes(parts.at(-1)) || endsWith(folder, o.java.name.endsWith('.*') ? parts : parts.slice(0, -1));
  }
  return typeof o.specifier === 'string' && !o.specifier.includes('/') && target.stems.includes(o.specifier);
}

/** Does this character end a path? A table, because it is asked for every character around every mention. */
const ENDS = Uint8Array.from({ length: 128 }, (_, c) => (/[\s'"`()<>{}[\],;=|\\]/.test(String.fromCharCode(c)) ? 1 : 0));
const ends = (text, i) => { const c = text.charCodeAt(i); return c < 128 ? ENDS[c] === 1 : c === 160 || c === 8232 || c === 8233; };
const QUOTE = /['"`]/;
const ROOT_DIR = '<rootDir>';
/** A program that is given a file to run, and its options: the file may be written without its ending. */
const RUNS = /\b(?:node|nodemon|tsx|ts-node|bun|python3?)(?:\s{1,4}-{1,2}[\w=-]{1,60}){0,8}\s{1,4}$/;
const PER_PASS = 25;
/** A word longer than this is no path anybody wrote. */
const MAX_WORD = 1000;
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The first place of one file that names one of `targets` where nothing was followed: `{ line, why }`, or null. */
function mention({ rel, text }, targets, patterns, { files, failed, computed, settled, uses, check }) {
  const by = readers(rel, text);
  const read = !failed.has(rel) && by.some((x) => IMPORTS.has(x.id));
  const source = by.some((x) => IMPORTS.has(x.id));
  const decision = !source && otherDecision(rel);
  const settings = !source && (decision || LANGUAGES.settings.endings.includes(ext(rel)) || LANGUAGES.settings.names.includes(path.posix.basename(rel).toLowerCase()));
  if (!source && (settings ? !uses : LANGUAGES.notCode.includes(ext(rel)) || ext(rel) === '')) return null;
  const spoken = by[0]?.id === 'python-imports' ? 'python' : language(rel);
  let turn = 0;
  for (const pattern of patterns) {
    check();
    let stop = 0; // the end of the last part looked at
    let start = 0; // the word being read, and how far it is known
    let reach = 0;
    let line = 1; // of the character `at`
    let at = 0;
    for (const m of text.matchAll(pattern)) {
      if ((turn += 1) % 1024 === 0) check();
      // The name has to be the last part of the path. Each character is looked at once, however many names a word holds.
      let end = m.index + m[0].length;
      if (stop < end) stop = end;
      while (stop < text.length && !ends(text, stop) && text[stop] !== '/') stop += 1;
      end = stop;
      if (text[end] === '/' && !ends(text, end + 1)) continue;
      if (m.index >= reach) for (start = m.index; start > reach && !ends(text, start - 1);) start -= 1;
      reach = end;
      if (end - start >= MAX_WORD) continue;
      const word = text.slice(start, end);
      const inRoot = text.startsWith(ROOT_DIR, start - ROOT_DIR.length); // the folder of the project, as jest writes it
      const quoted = (inRoot || QUOTE.test(text[start - 1] ?? '')) && QUOTE.test(text[end] ?? '');
      const low = m[0].toLowerCase();
      if (computed && quoted) for (let n = text.indexOf('\n', at); n !== -1 && n < start; n = text.indexOf('\n', at)) { line += 1; at = n + 1; }
      if (settings) {
        // The whole path, from the root or from the folder of the file, with the ending or without: a bare name in a settings
        // file says little, unless a program is told to run it. `shop.cli:main` is a path of Python.
        const said = word.replace(/^\/+/, '').replace(/:\d*$/, '').replace(/\.{1,100}$/, '');
        const to = (decision ? upwards(path.posix.dirname(rel)) : ['.', path.posix.dirname(rel)]).map((d) => join(d, said)).filter((p) => p !== null);
        const whole = said.includes('/') || RUNS.test(lineAt(text, start));
        const meant = (t) => to.includes(t.file) || (whole && t.paths.some((p) => to.includes(p.join('/')))) || (language(t.file) === 'python' && sameModule(said.split(':')[0], t, false));
        if (targets.some((t) => t.file !== rel && meant(t))) return { line: text.slice(0, start).split('\n').length, why: decision ? 'names it, in a decision record that is not Markdown' : 'names it, in a settings file' };
        continue;
      }
      const loose = !read || (computed?.has(line) ?? false);
      const found = targets.some((t) => {
        if (t.file === rel || !t.stems.some((s) => s.toLowerCase() === low)) return false;
        if (spoken !== 'other' && spoken === language(t.file)) {
          if (!read) return sameModule(word, t, true);
          if (spoken === 'java') return sameModule(word, t, path.posix.dirname(rel) === path.posix.dirname(t.file)) && !/^\s*import\b/.test(lineAt(text, start));
          if (quoted && sameModule(word, t, /import/.test(lineAt(text, start)))) return true;
        }
        return (quoted || !read) && samePath(inRoot ? word.replace(/^\/+/, '') : word, rel, t, files, quoted && (loose || inRoot) ? 'bare' : '');
      });
      if (!found) continue;
      for (let n = text.indexOf('\n', at); n !== -1 && n < start; n = text.indexOf('\n', at)) { line += 1; at = n + 1; }
      if (!settled?.get(line)?.has(low)) return { line, why: read ? 'names it, and nothing was followed there' : `names it, and ${failed.get(rel) ?? 'its imports are not read'}` };
    }
  }
  return null;
}

/** What stands before `i` on its line, or the last part of it: a line may be the whole file. */
const lineAt = (text, i) => { const near = text.slice(Math.max(0, i - MAX_WORD), i); return near.slice(near.lastIndexOf('\n') + 1); };

/**
 * `[{ path, line, why }]`, one for each file, for the files `asked` about. `each(f)` is called with every file of the
 * tree and its text; `uses` asks for settings files too, which import nothing; `check` throws when the time is over. `open` and `unopened` come from the build. A path that may not be printed has `path` null.
 */
export function concerning(asked, { graph, open, unopened, each, uses = false, check = () => {} }) {
  const targets = asked.map(namesOf);
  const files = new Set(graph.nodes.filter((n) => n.kind === 'file').map((n) => n.path));
  const failed = new Map(graph.build.errors.filter((e) => IMPORTS.has(e.extractor)).map((e) => [e.path, `it could not be read, or not to the end (${e.reason})`]));
  const computed = new Map(); // the lines of each file that load a computed name
  for (const o of open) if (o.specifier === null) computed.set(o.path, (computed.get(o.path) ?? new Set()).add(o.line));
  // Lines whose import was followed to a file, by the names of that file: the same words are no doubt about another.
  const settled = new Map();
  const settle = (file, line, to) => { if (!settled.has(file)) settled.set(file, new Map()); const lines = settled.get(file); if (!lines.has(line)) lines.set(line, new Set()); for (const s of namesOf(to).stems) lines.get(line).add(s.toLowerCase()); };
  const pathOf = new Map(graph.nodes.map((n) => [n.id, n.path]));
  for (const e of graph.edges) if ((e.kind === 'imports' || (uses && e.kind !== 'contains')) && e.to.startsWith('file:')) settle(e.evidence.path, e.evidence.line, pathOf.get(e.to));
  for (const o of open) for (const f of o.files ?? []) settle(o.path, o.line, f);
  const places = new Map();
  const add = (p) => { const there = places.get(p.path); if (!there || p.line < there.line) places.set(p.path, p); };
  for (const o of open) if (targets.some((t) => openImport(o, t))) add({ path: o.path, line: o.line, why: o.files ? `possible import (${o.why})` : `an import that was not followed (${o.reason})` });
  const stems = [...new Set(targets.flatMap((t) => t.stems))];
  const patterns = Array.from({ length: Math.ceil(stems.length / PER_PASS) }, (_, i) => new RegExp(`(?<![\\p{L}\\p{N}_$-])(?:${stems.slice(i * PER_PASS, (i + 1) * PER_PASS).map(escaped).join('|')})(?![\\p{L}\\p{N}_$-])`, 'giu'));
  each((f) => {
    if (f.text === null) {
      if (failed.has(f.rel) && targets.some((t) => mayImport(f.rel, t.file))) add({ path: f.rel, line: 1, why: failed.get(f.rel) });
      return;
    }
    const place = mention(f, targets, patterns, { files, failed, computed: computed.get(f.rel), settled: settled.get(f.rel), uses, check });
    if (place) add({ path: f.rel, ...place });
  });
  const closed = unopened.filter((u) => !HARMLESS.has(u.reason) && (u.dir || targets.some((t) => mayImport(u.path, t.file))))
    .map((u) => ({ path: u.printable ? u.path : null, line: null, why: `not opened (${u.reason})` }));
  return [...[...places.values()].sort((a, b) => (a.path < b.path ? -1 : 1)), ...closed];
}

/** The names a text search for these files should look for. */
export const searchNames = (asked) => [...new Set(asked.flatMap((f) => namesOf(f).stems.filter((s) => !/^(?:index|main|mod|__init__)$/.test(s) || !f.includes('/'))))];
