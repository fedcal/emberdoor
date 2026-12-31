#!/usr/bin/env node
// Emberdoor: does a change that adds a component, a helper or a token say what exists already and why it was not used?
// Apache-2.0. Node >= 22, standard library only. Reads files and git, changes nothing. It advises: exit 1 is for a
// person or for a project that decided to stop on it.
//
// Usage: node check-reuse-note.mjs --note handover.md [--base main] [--root .] [--exclude <path>]...
//
// What is new: every function, class or component that others can use, and every design token, that `--base` does not have. A file of Vue, Svelte or
// Astro is one component with the name of the file; what it defines inside is not read. For each, the search runs on the rest of the repository, and its best candidates must be in the note, each
// with a reason after "not used". With no candidate the note must say `Found: nothing`.
//
// Exit codes: 0 the note says it, or nothing was added; 1 it does not; 2 the change or the code could not be read.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { runGitWhole } from '../../../lib/safe-git.mjs';
import { startedDirectly } from '../../../lib/entry.mjs';
import { definitions } from './definitions.mjs';
import { search } from './find-existing.mjs';
import { exitWith, isTest, parseOptions, readSources, rootProblem } from './sources.mjs';

const TOP = 2;
/** A candidate has to carry this share of the words of the new name in its own, or the note fills up with strangers. */
const CLOSE = 0.6;

function git(root, args) {
  try { return runGitWhole(root, args, { timeoutMs: 30_000, maxBuffer: 64 * 1024 * 1024 }).output.toString('utf8'); } catch { throw new Error(`git ${args[0]} failed: is ${root} a repository, and does it have the base?`); }
}
const atBase = (root, base, file) => { try { return git(root, ['show', `${base}:./${file}`]); } catch { return null; } };

/** What others can use: exported in JavaScript and Go, not private in Python, a token in a stylesheet. Not a constant: it does no job. */
const OFFERED = {
  js: (line) => /^export\s+(default\s+)?(async\s+)?(function|class|abstract|(const|let)\s+[\w$]+[^=]*=\s*(async\b|function\b|\(|<|\w+\s*=>|styled|memo|forwardRef|defineComponent))/.test(line),
  python: (line, name) => /^(async\s+)?(def|class)\s/.test(line) && !name.startsWith('_'),
  go: (line, name) => /^(func|type)\s/.test(line) && /^\p{Lu}/u.test(name),
  css: (line, name) => /^(--|\$)/.test(name),
};
const offered = (f, d) => {
  if (!d.name || /^[{[]/.test(d.name) || d.name === 'main') return false;
  const from = f.text.lastIndexOf('\n', d.at - 1) + 1;
  const line = f.text.slice(from, `${f.text}\n`.indexOf('\n', from));
  return OFFERED[f.lang] ? OFFERED[f.lang](line, d.name) : /\b(public|pub|fun|function|class|interface|struct|trait)\b/.test(line);
};

const words = (name) => name.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const nameOfFile = (file) => { const bare = path.posix.basename(file, path.posix.extname(file)); return words(bare === 'index' ? path.posix.basename(path.posix.dirname(file)) : bare.replace(/^\+/, '')); };
const NAMELESS = /^export\s+default\s+(?:async\s+)?(?:\(|function\s*\*?\s*\(|class\s*(?:extends\b[^{]*)?\{|\w+\s*=>|(?:\w+\.)?(?:memo|forwardRef|defineComponent)\s*\()/m;
/** `export default () => ...` gives no name to what it exports: it gets the name of the file, on a line of its own that is not in the file. */
const nameless = (sources) => sources.files.filter((f) => f.lang === 'js' && NAMELESS.test(f.text) && !isTest(f.file)).map((f) => ({ file: f.file, lang: 'js', name: nameOfFile(f.file), text: `export function ${nameOfFile(f.file)}() {}\n`, component: true, was: (old) => NAMELESS.test(old) })).filter((c) => /^[\p{L}_$]/u.test(c.name));
/** One component for each file of Vue, Svelte or Astro. Its inside is not read, but its name is that of the file, or of the folder for `index`. */
export function fileComponents(sources) {
  return ['Vue', 'Svelte', 'Astro'].flatMap((l) => sources.unread[l] ?? []).map((file) => {
    const name = nameOfFile(file);
    return { file, lang: 'js', name, text: `export function ${name}() {}\n`, component: true };
  }).filter((c) => /^[\p{L}_$]/u.test(c.name));
}

/** `[{ file, name, line }]`: what the working tree has and the base has not. */
export function addedNames(root, base, sources) {
  if (base.startsWith('-')) throw new Error('--base is a branch or a commit');
  const changed = new Set([...git(root, ['diff', '--name-only', '-z', '--relative', base, '--']).split('\0'), ...git(root, ['ls-files', '-z', '--others', '--exclude-standard']).split('\0')].filter(Boolean));
  return sources.files.filter((f) => changed.has(f.file) && !isTest(f.file)).flatMap((f) => {
    const old = atBase(root, base, f.file);
    if (f.component) return old === null || (f.was && !f.was(old)) ? [{ file: f.file, name: f.name, line: 1 }] : [];
    const before = new Set(old !== null ? definitions({ ...f, text: old }).map((d) => d.name) : []);
    const seen = new Set();
    return definitions(f).filter((d) => offered(f, d) && !before.has(d.name) && !seen.has(d.name) && seen.add(d.name)).map((d) => ({ file: f.file, name: d.name, line: d.line }));
  });
}

const mentions = (note, name) => note.split('\n').filter((l) => new RegExp(`(?<![\\w-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(l));

export function noteProblems({ added, sources, note }) {
  const own = new Set(added.map((a) => `${a.file}:${a.name}`));
  const alone = [];
  const out = added.flatMap((a) => {
    const r = search(sources, a.name, { top: 20 });
    const close = (c) => c.why.filter((w) => w.includes(' in its name')).length / r.query.length >= CLOSE;
    const found = r.candidates.filter((c) => !own.has(`${c.file}:${c.name}`) && !c.test && close(c)).slice(0, TOP);
    if (!found.length && !mentions(note, a.name).length) alone.push(a.name);
    return found.flatMap((c) => {
      const lines = mentions(note, c.name);
      if (!lines.length) return [`${a.file}:${a.line}  ${a.name}: ${c.name} (${c.file}:${c.line}) may do the job, and the note does not name it`];
      return lines.some((l) => /not used\s*[:,(-]\s*\S+(\s+\S+){2,}/i.test(l)) ? [] : [`${a.file}:${a.line}  ${a.name}: the note names ${c.name} and gives no reason: "not used: <why>"`];
    });
  });
  if (alone.length && !/^\s*found:\s*nothing\b/im.test(note)) out.push(`nothing like ${alone.slice(0, 5).join(', ')}${alone.length > 5 ? ` and ${alone.length - 5} more` : ''} was found, and the note does not say that anybody looked: "Found: nothing"`);
  return out;
}

export function main(argv, out = console.log, err = console.error) {
  let o; let sources; let added; let note;
  try {
    o = parseOptions(argv, { values: { root: '.', base: 'main', note: '' }, lists: ['exclude'] });
    if (!o.note) throw new Error('--note needs the file of the hand-over or of the pull request');
    if (rootProblem(o.root)) throw new Error(rootProblem(o.root));
    note = readFileSync(o.note, 'utf8');
    const read = readSources(o.root, o);
    sources = { ...read, files: [...read.files, ...fileComponents(read), ...nameless(read)] };
    added = addedNames(o.root, o.base, sources);
  } catch (e) { err(`could not check: ${e.message}`); return 2; }
  const unread = Object.entries(sources.unread).map(([why, files]) => `${files.length} ${why}`);
  const problems = noteProblems({ added, sources, note });
  problems.forEach((p) => out(`FINDING  ${p}`));
  if (!problems.length) out(added.length ? `The note answers for ${added.length} new name(s).` : 'No new component, function or token in this change.');
  if (unread.length && !/^\s*not searched:\s*\S/im.test(note)) { err(`NOT SEARCHED  ${unread.join(', ')}, and the note does not say so`); return problems.length ? 1 : 2; }
  return problems.length ? 1 : 0;
}

if (startedDirectly(import.meta.url)) exitWith(main);
