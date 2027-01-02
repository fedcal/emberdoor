#!/usr/bin/env node
// Emberdoor: does a change that adds a component, a helper or a token say what exists already and why it was not used?
// Apache-2.0. Node >= 22, standard library only. Reads files and git, changes nothing. The default is to refactor
// and not to copy: a finding names the place to reuse and how. It stops nothing by itself: exit 1 is for a person, or for
// a project that put this check in its own CI because it wants to stop on it.
//
// Usage: node check-reuse-note.mjs --note handover.md [--base main] [--root .] [--exclude <path>]...
//
// What is new: every function, class or component that others can use, and every design token, that `--base` does not have. A file of Vue, Svelte or
// Astro is one component with the name of the file; what it defines inside is not read. For each, the search runs on the rest of the repository, and its best candidates must be in the note, each
// with "reused: <how>", "refactored: <what>" or "not used: <why>". A reason that puts the refactor off needs "follow-up: <where>". With no candidate the note must say `Found: nothing`.
//
// Exit codes: 0 the note says it, or nothing was added; 1 it does not; 2 the change or the code could not be read,
// also when a changed file was kept at the base in another form (Git LFS, git-crypt), which only a program of the project can read.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { runGitWhole } from '../../../lib/safe-git.mjs';
import { startedDirectly } from '../../../lib/entry.mjs';
import { definitions } from './definitions.mjs';
import { search } from './find-existing.mjs';
import { holds } from './inventory.mjs';
import { exitWith, isTest, parseOptions, readSources, rootProblem } from './sources.mjs';
import { flat } from '../../../lib/printable.mjs';

const TOP = 2;
/** A candidate has to carry this share of the words of the new name in its own, or the note fills up with strangers. */
const CLOSE = 0.6;

function git(root, args) {
  try { return runGitWhole(root, args, { timeoutMs: 30_000, maxBuffer: 64 * 1024 * 1024 }).output.toString('utf8'); } catch { throw new Error(`git ${args[0]} failed: is ${root} a repository, and does it have the base?`); }
}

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

const POINTER = /^version https:\/\/git-lfs\.github\.com\/spec\/v1\n[^]*^oid sha256:([0-9a-f]{64})$/m;
/** The text of a file at the base. Git LFS and git-crypt keep another form there: `same` when it still is this file, `hidden` when nobody can say without their program. */
function textAtBase(root, file, id) {
  const text = git(root, ['cat-file', 'blob', id]);
  const kept = POINTER.exec(text)?.[1];
  if (!kept) return text.includes('\0') ? { hidden: true } : { text };
  return createHash('sha256').update(readFileSync(path.join(root, file))).digest('hex') === kept ? { same: true } : { hidden: true };
}

/** `{ added: [{ file, name, line }], hidden: [file] }`: what the working tree has and the base has not. Files are compared with the objects of git here: `git diff` would start the filters that the project names. */
export function addedNames(root, base, sources) {
  if (base.startsWith('-')) throw new Error('--base is a branch or a commit');
  const ids = new Map(git(root, ['ls-tree', '-r', '-z', base]).split('\0').filter(Boolean).map((l) => { const [meta, file] = l.split('\t'); return [file, meta.split(' ')[2]]; }));
  const changed = sources.files.filter((f) => !isTest(f.file) && !(ids.has(f.file) && holds(root, f.file, ids.get(f.file))));
  const read = changed.map((f) => ({ f, old: ids.has(f.file) ? textAtBase(root, f.file, ids.get(f.file)) : { text: null } }));
  const added = read.filter(({ old }) => old.text !== undefined).flatMap(({ f, old: { text: old } }) => {
    if (f.component) return old === null || (f.was && !f.was(old)) ? [{ file: f.file, name: f.name, line: 1 }] : [];
    const before = new Set(old !== null ? definitions({ ...f, text: old }).map((d) => d.name) : []);
    const seen = new Set();
    return definitions(f).filter((d) => offered(f, d) && !before.has(d.name) && !seen.has(d.name) && seen.add(d.name)).map((d) => ({ file: f.file, name: d.name, line: d.line }));
  });
  return { added, hidden: [...new Set(read.filter(({ old }) => old.hidden).map(({ f }) => f.file))] };
}

const mentions = (note, name) => note.split('\n').filter((l) => new RegExp(`(?<![\\w-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(l));

/** The refactor in words that can be acted on: the place to call, to extend or to extract from. */
const proposal = (a, c) => `Refactor instead of copying: call ${c.name} from ${a.file}; if it lacks something that all its callers would accept, extend it in ${c.file}; if only a part is the same, extract the part that is the same and call it from both. Do it in this change and write "refactored: <what>". If it is not work for this change, write "not used: <why>; follow-up: <where>". If they differ for a reason, "not used: <why>" is enough.`;

const PUT_OFF = /\b(out of scope|outside (the|this) (scope|task|change)|another (task|change|time)|later|no time|not now|next (task|sprint|release)|follow[- ]?up|fuori (ambito|dal compito)|pi[uù] avanti|in seguito|un'altra (volta|attivit[aà]))\b/i;
const NO_PLACE = /^(to ?do|tbd|none|n\/a|later|yes|soon|\.\.\.|<.*>?)\W*$/i;
/** What one line of the note lacks as an answer for a candidate, or null. */
function answerProblem(line) {
  if (/\b(reused|refactored)\s*:\s*\S+\s+\S/i.test(line)) return null;
  if (!/not used\s*[:,(-]\s*\S+(\s+\S+){2,}/i.test(line)) return 'gives no reason: "reused: <how>", "refactored: <what>" or "not used: <why>"';
  const [why, where] = line.split(/\bfollow-up\s*:/i);
  if (where !== undefined ? !NO_PLACE.test(where.trim()) && where.trim() : !PUT_OFF.test(why)) return null;
  return 'puts the refactor off and does not say where it is recorded: "follow-up: <issue, task or file>"';
}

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
      const at = `${a.file}:${a.line}  ${a.name}: `;
      if (!lines.length) return [`${at}${c.name} (${c.file}:${c.line}) may do the job already, and the note does not name it. ${proposal(a, c)}`];
      const problem = lines.map(answerProblem).reduce((worst, p) => (p === null || worst === null ? null : p));
      return problem ? [`${at}the note names ${c.name} and ${problem}`] : [];
    });
  });
  if (alone.length && !/^\s*found:\s*nothing\b/im.test(note)) out.push(`nothing like ${alone.slice(0, 5).join(', ')}${alone.length > 5 ? ` and ${alone.length - 5} more` : ''} was found, and the note does not say that anybody looked: "Found: nothing"`);
  return out;
}

export function main(argv, out = console.log, err = console.error) {
  let o; let sources; let change; let note;
  try {
    o = parseOptions(argv, { values: { root: '.', base: 'main', note: '' }, lists: ['exclude'] });
    if (!o.note) throw new Error('--note needs the file of the hand-over or of the pull request');
    if (rootProblem(o.root)) throw new Error(rootProblem(o.root));
    note = readFileSync(o.note, 'utf8');
    const read = readSources(o.root, o);
    sources = { ...read, files: [...read.files, ...fileComponents(read), ...nameless(read)] };
    change = addedNames(o.root, o.base, sources);
  } catch (e) { err(flat(`could not check: ${e.message}`)); return 2; }
  const { added, hidden } = change;
  const left = { ...sources.unread, ...(hidden.length ? { [`changed, and kept at the base in another form, as Git LFS and git-crypt do (${hidden.slice(0, 3).join(', ')}${hidden.length > 3 ? ', ...' : ''})`]: hidden } : {}) };
  const unread = Object.entries(left).map(([why, files]) => `${files.length} ${why}`);
  const problems = noteProblems({ added, sources, note });
  problems.forEach((p) => out(flat(`FINDING  ${p}`)));
  if (problems.length) out('This check stops nothing by itself. A project that wants it to stop a merge puts it in its own CI.');
  else out(flat(added.length ? `The note answers for ${added.length} new name(s).` : 'No new component, function or token in this change.'));
  if (unread.length && !/^\s*not searched:\s*\S/im.test(note)) { err(flat(`NOT SEARCHED  ${unread.join(', ')}, and the note does not say so`)); return problems.length ? 1 : 2; }
  return problems.length ? 1 : 0;
}

if (startedDirectly(import.meta.url)) exitWith(main);
