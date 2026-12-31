#!/usr/bin/env node
// Emberdoor: is the interface of a shared component complete, free of one framework's words, and kept by the code?
// Apache-2.0. Node >= 22, standard library only.
//
// Usage: node check-interface.mjs interface.md [--component Button.jsx]... [--component Button.vue]
//
// interface.md holds the table of `references/sharing.md`, filled. Inputs and events are written
// `name (type): meaning`, several of them separated by a semicolon; `none` says that there is none.
//
// Exit codes: 0 complete, 1 something is missing or wrong, 2 a file could not be read or holds no such table.

import { readFileSync } from 'node:fs';
import { startedDirectly } from '../../../lib/entry.mjs';
import { exitWith, parseOptions } from './sources.mjs';
import { flat } from '../../../lib/printable.mjs';

export const LINES = ['Purpose', 'Required inputs', 'Optional inputs', 'Events', 'Content it accepts', 'States', 'Accessibility', 'What it refuses'];
const FRAMEWORK = /\b(props?|slots?|children|v-model|v-bind|emits?|hooks?|useState|useEffect|refs?|JSX|className|signals?|directives?|observables?|EventEmitter|ViewChild|ng-\w+|render props?|context provider|runes?|stores?|React|Vue|Angular|Svelte|Solid|Astro)\b|@(?:Input|Output)\b|\$(?:emit|props|state)\b/i;
const YES_NO = /^(boolean|bool|yes\s*\/\s*no|true\s*\/\s*false)\b/i;

/** `[{ name, type, rest }]` from one cell; an entry that has not that form has no name. */
const entries = (cell) => (/^none\b/i.test(cell) ? [] : cell.split(/;\s*/).filter((x) => x.trim()).map((x) => { const m = /^`?([\w-]+)`?\s*\(([^)]*)\)\s*:\s*(.+)$/s.exec(x.trim()); return m ? { name: m[1], type: m[2].trim(), rest: m[3].trim() } : { name: null, text: x.trim() }; }));

export function readInterface(markdown) {
  const rows = new Map([...markdown.matchAll(/^\|\s*\**([^|*]+?)\**\s*\|\s*(.*?)\s*\|\s*$/gm)].map((m) => [m[1].toLowerCase(), m[2].replace(/\\\|/g, '|')]));
  return LINES.some((l) => rows.has(l.toLowerCase())) ? Object.fromEntries(LINES.map((l) => [l, rows.get(l.toLowerCase()) ?? ''])) : null;
}

export function interfaceProblems(table) {
  const out = LINES.filter((l) => !table[l] || /^(todo|tbd|\.\.\.|-|\?)$/i.test(table[l])).map((l) => `"${l}" is empty: the component is not ready to be shared`);
  if (/\band\b/i.test(table.Purpose)) out.push('the purpose has an "and": two components, or one that is not understood yet');
  for (const l of LINES) { const m = FRAMEWORK.exec(table[l]); if (m) out.push(`"${l}" says "${m[0]}", a word of one framework`); }
  const inputs = [];
  for (const l of ['Required inputs', 'Optional inputs', 'Events']) for (const e of entries(table[l])) {
    if (!e.name) out.push(`"${l}": "${e.text}" is not written as name (type): meaning`);
    else if (l !== 'Events') inputs.push(e);
    if (e.name && l === 'Optional inputs' && !/\b(default|absent|without it|otherwise)\b/i.test(`${e.type} ${e.rest}`)) out.push(`${e.name}: optional, and nobody says what happens when it is absent`);
  }
  const yesNo = inputs.filter((e) => YES_NO.test(e.type) && !/\bwith any other\b/i.test(e.rest));
  if (yesNo.length > 1) out.push(`${yesNo.map((e) => e.name).join(' and ')} are yes/no: can they both be yes? If not, make one input with named values; if so, write "with any other" in their meaning`);
  return out;
}

const spellings = (name) => { const words = name.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase().split(/[-_]/); const camel = words.map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join(''); return [camel, words.join('-'), words.join('_'), `on${camel[0].toUpperCase()}${camel.slice(1)}`]; };

/** Inputs and events of the table that the source of a component never names. */
export const notIn = (table, source) => ['Required inputs', 'Optional inputs', 'Events'].flatMap((l) => entries(table[l])).filter((e) => e.name && !spellings(e.name).some((s) => new RegExp(`(?<![\\w-])${s}(?![\\w-])`).test(source))).map((e) => e.name);

export function main(argv, out = console.log, err = console.error) {
  let o; let table; let components;
  try {
    o = parseOptions(argv, { lists: ['component'] });
    if (o.rest.length !== 1) throw new Error('usage: check-interface.mjs interface.md [--component <file>]...');
    table = readInterface(readFileSync(o.rest[0], 'utf8'));
    if (!table) throw new Error(`${o.rest[0]} has no interface table: copy the one of references/sharing.md`);
    components = o.component.map((f) => [f, readFileSync(f, 'utf8')]);
  } catch (e) { err(flat(e.message)); return 2; }
  const problems = [...interfaceProblems(table), ...components.flatMap(([f, source]) => notIn(table, source).map((n) => `${f} does not have "${n}"`))];
  problems.forEach((p) => out(flat(`FINDING  ${p}`)));
  if (!problems.length) out(flat(`Complete: ${LINES.length} lines${components.length ? `, and ${components.length} component(s) name every input and event` : ''}.`));
  return problems.length ? 1 : 0;
}

if (startedDirectly(import.meta.url)) exitWith(main);
