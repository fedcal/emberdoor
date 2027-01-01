#!/usr/bin/env node
// Emberdoor: patterns that the code seems to use already. A reading of shapes and names, never a proof.
// Apache-2.0. Node >= 22, standard library only. Reads files, changes none.
//
// Usage: node recognise.mjs [--root .] [--exclude <path>]... [--json]
//
// It looks for three: a repository (functions with queries kept in one place), an observer (functions put on a list and
// called later) and a state machine (a table of allowed moves). It reads JavaScript, TypeScript and Python. What it does
// not list may still be there under another shape.
//
// Exit codes: 0 everything it can read was read, found or not; 2 some code was not read, or there was none.

import process from 'node:process';
import { startedDirectly } from '../../../lib/entry.mjs';
import { definitions } from '../../find-existing-code/scripts/definitions.mjs';
import { describeSources, exitWith, isTest, parseOptions, readSources, rootProblem } from '../../find-existing-code/scripts/sources.mjs';
import { flat, printJson } from '../../../lib/printable.mjs';

const READS = new Set(['js', 'python']);
const QUERY = /["'`]\s*(?:select\s[\s\S]*?\sfrom|insert\s+into|update\s+\w+\s+set|delete\s+from)\s|\.(?:query|execute|executemany|findMany|findUnique|findFirst|find_one|insert_one|update_one|delete_one|insertOne|updateOne|deleteOne|fetchall|fetchone)\(|\bsession\.(?:query|scalars|execute)\(/i;
const STORE_NAME = /(repository|repo|store|dao|gateway|queries)$/i;
/** The call of what was put on the list: itself, or a method whose name says that it is told something. */
const CALL = '(?:\\??\\.(?:update|notify|next|emit|handle\\w*|on[A-Z_]\\w*|call|dispatch|receive|send))?(?:\\?\\.)?\\(';
const ABOUT_STATES = /stat(e|us)|transition|allowed|\bnext\b|next_?(step|phase)|moves?|phase|stage|lifecycle|workflow/i;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lineAt = (text, at) => text.slice(0, at).split('\n').length;
const withoutComments = (f) => f.text.replace(f.lang === 'python' ? /#[^\n]*/g : /\/\*[\s\S]*?\*\/|(?<!:)\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '));

/** Functions that hold a query. A function around another one is not counted twice. */
const queriesIn = (f) => f.defs.filter((d) => d.isFunction && QUERY.test(d.body) && !f.defs.some((x) => x !== d && x.isFunction && x.at > d.at && x.end <= d.end && QUERY.test(x.body)));

function repositories(files) {
  const holders = files.map((f) => ({ f, queries: queriesIn(f) })).filter((x) => x.queries.length);
  return holders.flatMap(({ f, queries }) => {
    const type = f.defs.find((d) => !d.isFunction && STORE_NAME.test(d.name) && queries.filter((q) => q.at > d.at && q.end <= d.end).length >= 2);
    const alone = holders.length === 1 && queries.length >= 2;
    const named = STORE_NAME.test(f.file.replace(/\.\w+$/, '')) && queries.length >= 2;
    if (!type && !alone && !named) return [];
    const others = holders.length - 1;
    return [{ id: 'repository', file: f.file, line: (type ?? queries[0]).line, name: type?.name ?? queries[0].name, evidence: `${queries.length} functions with queries (${queries.slice(0, 3).map((q) => q.name).join(', ')}); ${others ? `${others} other file(s) hold queries too` : 'no other file holds one'}` }];
  });
}

function observers(files) {
  return files.flatMap((f) => {
    const text = withoutComments(f);
    const out = [];
    for (const d of f.defs.filter((x) => x.isFunction && x.params)) {
      const params = d.params.split(',').map((p) => /[A-Za-z_$][\w$]*/.exec(p)?.[0]).filter((p) => p && p !== 'self');
      for (const m of d.body.matchAll(/([\w$#]+)(?:\[[^\]]*\]|\.get\([^)]*\)|\.setdefault\([^)]*\))?\??\.(?:push|add|append|set)\(([^()]*)\)/g)) {
        const [, list, given] = m;
        if (!params.some((p) => new RegExp(`(?<![\\w$])${esc(p)}(?![\\w$])`).test(given))) continue;
        const call = calledFrom(text, list);
        if (call && !out.some((o) => o.list === list)) out.push({ id: 'observer', list, file: f.file, line: d.line, name: d.name, evidence: `${d.name} puts a function on "${list}", and line ${lineAt(text, call.index)} calls each one` });
      }
    }
    return out;
  });
}

/** The place where every member of a list is called: `for (const l of list) l(x)`, `list.forEach((l) => l(x))`, `for l in self.list: l(x)`. */
function calledFrom(text, list) {
  const name = `(?:[\\w$.]*\\.)?${esc(list)}`;
  for (const re of [
    new RegExp(`for\\s*\\(\\s*(?:const|let|var)\\s+([\\w$]+)\\s+of\\s+[^)\\n]*?${name}[^\\n]*?\\)\\s*\\{?\\s*\\1${CALL}`),
    new RegExp(`${name}[^;\\n]{0,40}?\\.forEach\\(\\s*\\(?\\s*([\\w$]+)\\s*\\)?\\s*=>\\s*\\{?\\s*\\1${CALL}`),
    new RegExp(`for\\s+(\\w+)\\s+in\\s+[^:\\n]*?${name}[^:\\n]*:\\s*\\1${CALL}`),
  ]) { const m = re.exec(text); if (m) return m; }
  return null;
}

const nameOf = (s) => /["'`]?([\w$.-]+)["'`]?\s*$/.exec(s.trim())?.[1]?.split('.').at(-1) ?? null;

/** A table whose keys are states and whose values are the states each may move to. */
function stateMachines(files) {
  return files.flatMap((f) => {
    const text = withoutComments(f);
    return [...text.matchAll(/(?<![\w$.])(?!(?:const|let|var|export|static|readonly|final|default)\b)([A-Za-z_$][\w$]*)[ \t]*(?::[^=\n;{}]*)?=\s*(?:Object\.freeze\(|new Map\()?\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g)].flatMap((m) => {
      const rows = [...m[2].matchAll(/(?:^|[,{\n])\s*(\[?["'`]?[\w$.-]+["'`]?\]?)\s*:\s*(?:(?:new Set|frozenset|set)\(\s*[[{(]?|[[{(])([^\]}):]*)[\]})]/g)].map((r) => ({ from: nameOf(r[1].replace(/[[\]]/g, '')), to: r[2].split(',').map(nameOf).filter(Boolean) }));
      const states = new Set(rows.map((r) => r.from));
      const moves = rows.flatMap((r) => r.to.filter((to) => to !== r.from));
      if (!ABOUT_STATES.test(m[0].slice(0, m[0].indexOf('{')))) return [];
      if (rows.length < 2 || !moves.length || moves.some((to) => !states.has(to) && !/^[A-Z_]+$|^[a-z_-]+$/.test(to))) return [];
      // Most targets have to be states of the table themselves; a table of lists of anything else is no machine.
      if (moves.filter((to) => states.has(to)).length < Math.max(2, moves.length / 2)) return [];
      const at = m.index + m[0].indexOf(m[1]);
      return [{ id: 'state', file: f.file, line: lineAt(text, at), name: m[1], evidence: `a table of ${rows.length} states and the ${moves.length} moves between them (${rows[0].from} to ${rows[0].to.join(' or ') || 'nothing'})` }];
    });
  });
}

/** `{ found: [{ id, file, line, name, evidence }], sources }`. */
export function recognise(root, { exclude = [] } = {}) {
  const sources = readSources(root, { exclude });
  const files = sources.files.filter((f) => READS.has(f.lang) && !isTest(f.file)).map((f) => ({ ...f, defs: definitions(f).map((d) => ({ ...d, isFunction: f.lang === 'python' ? /\bdef[ \t]+$/.test(f.text.slice(Math.max(0, d.at - 12), d.at)) : !/\b(?:class|interface|enum|type|namespace)[ \t]+$/.test(f.text.slice(Math.max(0, d.at - 14), d.at)) && /^[^\n]*\(/.test(d.body) })) }));
  const other = sources.files.filter((f) => !READS.has(f.lang) && f.lang !== 'css').map((f) => f.file);
  return { found: [...repositories(files), ...observers(files), ...stateMachines(files)].sort((a, b) => a.id.localeCompare(b.id) || a.file.localeCompare(b.file)), files: files.length, sources: { ...sources, unread: { ...sources.unread, ...(other.length ? { 'in a language this does not read': other } : {}) } } };
}

export const LABEL = { repository: 'repository', observer: 'observer', state: 'state machine' };

export function main(argv, out = console.log, err = console.error) {
  let o;
  try { o = parseOptions(argv, { values: { root: '.' }, lists: ['exclude'], flags: ['json'] }); } catch (e) { err(flat(e.message)); return 2; }
  const problem = rootProblem(o.root);
  if (problem) { err(flat(problem)); return 2; }
  const r = recognise(o.root, o);
  if (o.json) out(printJson({ reading: true, found: r.found.map(({ list, ...f }) => f), notRead: r.sources.unread }));
  else {
    for (const f of r.found) out(`${flat(f.file)}:${f.line}  looks like ${/^[aeiou]/.test(LABEL[f.id]) ? 'an' : 'a'} ${LABEL[f.id]}: ${flat(f.name)}\n      ${flat(f.evidence)}`);
    out(flat(r.found.length ? 'A reading of shapes and names, not a proof: open each place before you rely on it.' : 'No repository, observer or state machine was recognised. They may be there in another shape.'));
    for (const l of describeSources(r.sources)) out(flat(l));
  }
  return !r.files || Object.keys(r.sources.unread).length ? 2 : 0;
}

if (startedDirectly(import.meta.url)) exitWith(main);
