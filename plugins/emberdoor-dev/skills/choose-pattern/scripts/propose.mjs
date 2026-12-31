#!/usr/bin/env node
// Emberdoor: from the forces and the numbers of a problem to the options worth comparing. "No pattern" is always the first.
// Apache-2.0. Node >= 22, standard library only.
//
// Usage: node propose.mjs problem.json [--root .] [--language python|go|typescript] [--top 2]
//
// problem.json: { "problem": "...", "forces": ["..."], "attributes": [{ "name": "...", "number": "1 day" }], "proposed": "strategy" }
// The language is that of most files under --root. The options are found by the words of the forces, so they are where to
// start reading and not a verdict: `patterns.mjs judge` checks the choice.
//
// Exit codes: 0 options, 1 the forces or a number are missing (it asks, and names no pattern), 2 not readable.

import { readFileSync } from 'node:fs';
import process from 'node:process';
import { startedDirectly } from '../../../lib/entry.mjs';
import { queryWords } from '../../find-existing-code/scripts/find-existing.mjs';
import { exitWith, parseOptions, readSources, rootProblem } from '../../find-existing-code/scripts/sources.mjs';
import { CATALOGUE, judgeChoice } from './patterns.mjs';
import { LABEL, recognise } from './recognise.mjs';
import { flat } from '../../../lib/printable.mjs';

const LANGUAGES = { python: 'python', go: 'go', js: 'typescript' };
const COMMON = new Set('a an the be is are was has have had it its this that which who one two each every same more other than then when where what how while with without and or but not no nor to of in on at by for from into over under must may can could should would will do does did done new way ways part parts thing things change changes changed need needs person people code last time times'.split(' '));

/** What is missing before a pattern may be named: the question that `judge` asks, asked before there is a choice. */
export function questions(problem) {
  const r = judgeChoice({ ...problem, options: [{ id: 'none' }, { id: 'to be found' }], chosen: 'none' }, []);
  return r.verdict === 'accepted' ? [] : r.lines;
}

const wordsOf = (s) => queryWords(s).filter((w) => !COMMON.has(w.word) && w.word.length > 2);

/** Patterns whose force shares words with the forces given, best first. A word in few entries counts more. */
export function matching(problem, patterns) {
  const asked = wordsOf([problem.problem ?? '', ...problem.forces].join(' '));
  const entries = patterns.map((p) => ({ p, words: new Set(wordsOf(`${p.force ?? ''} ${p.warning ?? ''} ${p.name}`).map((w) => w.stem)) }));
  const has = (e, w) => e.words.has(w.stem) || [...w.same].some((s) => e.words.has(s));
  const weight = asked.map((w) => { const n = entries.filter((e) => has(e, w)).length; return n ? Math.log(1 + entries.length / n) : 0; });
  return entries.map((e) => { const hit = asked.filter((w) => has(e, w)); return { p: e.p, hit: hit.map((w) => w.word), score: hit.reduce((sum, w) => sum + weight[asked.indexOf(w)], 0) }; })
    .filter((x) => x.hit.length >= 2).sort((a, b) => b.score - a.score || a.p.id.localeCompare(b.p.id));
}

export function languageOf(sources) {
  const count = {};
  for (const f of sources.files) if (LANGUAGES[f.lang]) count[LANGUAGES[f.lang]] = (count[LANGUAGES[f.lang]] ?? 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export function propose(problem, { patterns, language = null, already = [], top = 2 }) {
  const ask = questions(problem);
  if (ask.length) return { ask, options: [] };
  const found = matching(problem, patterns).slice(0, top);
  const named = patterns.find((p) => p.id === problem.proposed);
  if (named && !found.some((x) => x.p.id === named.id)) found.push({ p: named, hit: [], proposed: true });
  const options = [{ id: 'none', first: found[0]?.p.first ?? 'A function, a module, or what the language already has.' }, ...found.map(({ p, hit, proposed }) => ({ id: p.id, name: p.name, hit, proposed: Boolean(proposed), owner: p.owner, force: p.force, cost: p.cost, notWhen: p.notWhen, idiom: language ? p.idiom?.[language] : p.idiom }))];
  return { ask, options, already };
}

function describe(r, language) {
  const lines = [];
  for (const o of r.options) {
    if (o.id === 'none') { lines.push(`none: no pattern. ${o.first}`, '  Enough, unless one of your numbers rules it out.'); continue; }
    if (o.owner) { lines.push(`${o.id}: ask ${o.owner}, which owns it.`); continue; }
    lines.push(`${o.id}: ${o.name}`, `  Resolves:  ${o.force}`, `  Costs:     ${o.cost}`, `  Not when:  ${o.notWhen}`, `  ${language ? `In ${language}: ${o.idiom}` : 'The language was not recognised: give --language'}`, o.hit.length ? `  Because of: ${o.hit.join(', ')}` : '  Named by you. None of its words are in your forces: check that it is your problem.');
  }
  if (r.options.length === 1) lines.push('No entry of the catalogue shares two words with your forces. The catalogue is in English: write the forces in English, or read all of it with patterns.mjs list.');
  for (const id of new Set(r.already.map((a) => a.id))) {
    const places = r.already.filter((a) => a.id === id).map((a) => `${a.file}:${a.line}`);
    lines.push(`The code already looks like it has a ${LABEL[id]} at ${places.slice(0, 3).join(', ')}${places.length > 3 ? ` and ${places.length - 3} more` : ''} (a reading). ${r.options.some((o) => o.id === id) ? 'Continue that way, or say why not.' : 'If your choice answers the same force, say what it costs to have both: two ways to learn, and every reader asking which one is right.'}`);
  }
  return lines;
}

export function main(argv, out = console.log, err = console.error) {
  let o; let problem; let patterns;
  try {
    o = parseOptions(argv, { values: { root: '', language: '', top: 2 } });
    if (o.rest.length !== 1) throw new Error('usage: propose.mjs problem.json [--root .] [--language python|go|typescript]');
    if (o.language && !Object.values(LANGUAGES).includes(o.language)) throw new Error('--language is python, go or typescript');
    if (!Number.isInteger(o.top) || o.top < 1) throw new Error('--top is a whole number of 1 or more');
    if (o.root && rootProblem(o.root)) throw new Error(rootProblem(o.root));
    problem = JSON.parse(readFileSync(o.rest[0], 'utf8'));
    if (problem === null || typeof problem !== 'object' || Array.isArray(problem)) throw new Error(`${o.rest[0]} holds no problem`);
    patterns = JSON.parse(readFileSync(CATALOGUE, 'utf8')).patterns;
  } catch (e) { err(flat(e.message)); return 2; }
  const language = o.language || (o.root ? languageOf(readSources(o.root)) : null);
  const ask = questions(problem);
  const r = ask.length ? { ask, options: [] } : propose(problem, { patterns, language, already: o.root ? recognise(o.root).found : [], top: o.top });
  if (r.ask.length) { r.ask.forEach((l) => out(flat(l))); return 1; }
  describe(r, language).forEach((l) => out(flat(l)));
  return 0;
}

if (startedDirectly(import.meta.url)) exitWith(main);
