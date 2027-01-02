/**
 * The programs of data/active-test-programs.json, and what makes that file unusable.
 *
 *   loadPrograms(doc)       Map: a name in small letters -> { name, category, reads, dashes, scripts, takes, alone, glued, secret, to, from, skip, itself, ordinary };
 *                           `itself`: options that, given alone, only look after the program, as an update of its own files
 *   programProblems(doc)    every reason the file cannot be used, as sentences; empty when there is none
 *   plainName(word)         the name a shell would look for: no folder, no .exe, .cmd, .bat or .ps1, small letters
 *
 * The match is on a whole command name, so a name must be one: a blank, a slash or a pattern in it would never match and
 * would leave the program outside the gate with nobody noticing.
 */
import fs from 'node:fs';
import { isDay } from '../plain-values.mjs';

export const CATEGORIES = Object.freeze(['network-scanning', 'web-scanning', 'credential-testing', 'exploitation', 'wireless-testing', 'post-exploitation']);
const READS = ['words', 'first', 'option', 'none', 'never'];
const LISTS = ['takes', 'alone', 'to', 'from'];
const NAME = /^[a-z0-9][a-z0-9._+-]*$/;
/** Names many scripts give to their own commands: gating one would refuse work that has nothing to do with a test. */
const COMMON = new Set(['sh', 'bash', 'zsh', 'cmd', 'node', 'python', 'python3', 'perl', 'ruby', 'git', 'npm', 'npx', 'curl', 'wget', 'ssh', 'docker', 'make', 'test', 'run', 'scan', 'start', 'build', 'java', 'go', 'cat', 'echo', 'grep', 'find', 'sudo', 'env', 'nc', 'openssl']);

/** A word that is its own plain name, as nearly all are. */
const IS_PLAIN = /^[a-z0-9_-]*$/;
const nameOf = (word) => (IS_PLAIN.test(word) ? String(word) : String(word).replace(/^["']|["']$/g, '').replaceAll('\\', '/').split('/').at(-1).toLowerCase().replace(/\.(exe|cmd|bat|ps1)$/, ''));
/** The word of a command is asked for twice in a row: as a listed program, and as one that starts another. */
let last = { word: '', name: '' };
export const plainName = (word) => {
  if (word !== last.word) last = { word, name: nameOf(word) };
  return last.name;
};

export function readFile(url = new URL('../../data/active-test-programs.json', import.meta.url)) {
  return JSON.parse(fs.readFileSync(url, 'utf8'));
}

export function programProblems(doc) {
  const out = [];
  const here = Object.keys(doc?.categories ?? {});
  for (const c of CATEGORIES) if (!here.includes(c)) out.push(`the category ${c} is missing`);
  for (const c of here) if (!CATEGORIES.includes(c)) out.push(`${c} is not an activity a permission can allow`);
  if (!/^https:\/\//.test(doc?.source?.url ?? '') || !isDay(doc?.source?.checkedOn)) out.push('it has no source with the day it was read');
  const seen = new Map();
  for (const [category, { programs = [] }] of Object.entries(doc?.categories ?? {})) {
    if (!programs.length) out.push(`${category} lists no program`);
    for (const p of programs) {
      if (!p.names?.length) { out.push(`an entry of ${category} has no name`); continue; }
      for (const name of p.names) {
        if (!NAME.test(name) || plainName(name) !== name) out.push(`${JSON.stringify(name)} can never be the name of a command as the gate reads it`);
        if (COMMON.has(name)) out.push(`${name} is a common command, and would refuse work that is no test`);
        if (seen.has(name)) out.push(`${name} stands in ${seen.get(name)} and in ${category}`);
        seen.set(name, category);
      }
      if (!READS.includes(p.reads)) out.push(`${p.names[0]} does not say where its targets stand`);
      if (p.reads === 'option' && !p.to?.length) out.push(`${p.names[0]}: "option" needs the options of "to"`);
      if (p.another && !(p.another.first?.length && p.another.unless?.length)) out.push(`${p.names[0]}: "another" needs its first words and the options that rule it out`);
      const options = LISTS.flatMap((k) => p[k] ?? []);
      for (const o of [...options, ...(p.itself ?? []), ...(p.glued ?? []), ...(p.secret ?? []), ...(p.scripts ? [p.scripts.option] : [])]) if (!/^-{1,2}[A-Za-z0-9][\w-]*$/.test(o)) out.push(`${p.names[0]}: ${JSON.stringify(o)} is not an option`);
      if (new Set(options).size !== options.length) out.push(`${p.names[0]}: one option stands in two lists`);
    }
  }
  for (const name of doc?.ordinary ?? []) if (!seen.has(name)) out.push(`${name} is called an ordinary word and is not in the list`);
  return out;
}

export function loadPrograms(doc = readFile()) {
  const problems = programProblems(doc);
  if (problems.length) throw new Error(`the list of programs cannot be used: ${problems[0]}`);
  const none = { dashes: 'exact', scripts: null, another: null, takes: [], alone: [], glued: [], secret: [], to: [], from: [], skip: [], itself: [] };
  return new Map(Object.entries(doc.categories).flatMap(([category, { programs }]) => programs.flatMap(({ names, ...spec }) => names.map((name) => [name, { ...none, ...spec, name, category, ordinary: (doc.ordinary ?? []).includes(name) }]))));
}
