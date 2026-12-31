#!/usr/bin/env node
/**
 * brief-lint — does a policy brief or a consultation response keep evidence, position and doubt apart?
 *
 *   node brief-lint.mjs <brief.md> [--root <dir>] [--json]
 *
 * It asks for four parts, by their headings, in English or Italian: the question asked, the evidence, the position,
 * what is not known. Each item of the evidence carries a source tier from S1 to S6, a link or a file, and two dates:
 * when the source was published and when it was read. A sentence that says what a law requires is allowed only as a
 * quotation in the evidence.
 *
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: no file, or one with no headings.
 * Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { args, createCheck, projectText } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';

const LIMIT = 'It does not open the sources, and it does not say that the position is right or that the law says so.';
const PARTS = [
  ['question', /^(the )?question|^(la )?domanda|^(il )?quesito/i],
  ['evidence', /^(the )?evidence|^(le )?(prove|evidenze)/i],
  ['position', /^(our |the )?position|^(la )?(nostra )?posizione/i],
  ['not-known', /^what (is not|we do not) know|^unknowns|^(che )?cosa non (si sa|sappiamo)/i],
];
const DATE = /(?<!\d)\d{4}(?:-\d{2}(?:-\d{2})?)?(?![\d-])/g;
const LAW = /\b(law|act|regulation|directive|decree|article|legge|regolamento|direttiva|decreto|articolo|codice)\b.{0,60}\b(requires?|obliges?|prohibits?|permits?|forbids?|allows?|mandates?|richiede|impone|obbliga|vieta|consente|permette)\b/i;
const QUOTED = /["\u201C\u00AB>].{10,}/;

/** [{ title, line, items: [{ line, text }] }]. An item is a paragraph or one entry of a list. */
function sections(text) {
  const out = [];
  let item = null;
  text.split(/\r?\n/).forEach((raw, i) => {
    const heading = /^#{1,6}\s+(?:\d+[.)]\s*)?(.+?)\s*#*$/.exec(raw);
    if (heading) { out.push({ title: heading[1], line: i + 1, items: [] }); item = null; return; }
    if (!raw.trim()) { item = null; return; }
    if (!out.length) return;
    if (!item || /^\s*(?:[-*+]|\d+[.)])\s/.test(raw)) { item = { line: i + 1, text: raw.trim() }; out.at(-1).items.push(item); } else item.text += ` ${raw.trim()}`;
  });
  return out;
}

function checkEvidence(check, file, item, root) {
  const lacks = [];
  if (!/\bS[1-6]\b/.test(item.text)) lacks.push('a source tier from S1 to S6');
  const link = /https?:\/\/\S+/.test(item.text);
  const local = [...item.text.matchAll(/\]\(([^)\s]+)\)|`([^`]+)`/g)].some((m) => fs.existsSync(path.resolve(root, m[1] ?? m[2])));
  if (!link && !local) lacks.push('a link, or a file of the project');
  if ((item.text.replace(/https?:\/\/\S+/g, ' ').match(DATE) ?? []).length < 2) lacks.push('two dates, published and read');
  if (lacks.length) check.find('evidence-without-source', `${file}:${item.line} lacks ${lacks.join(', ')}`);
}

function main([file, ...argv]) {
  const o = args(argv, { values: ['root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error || !file || file.startsWith('--')) { check.unmeasured(o.error ?? 'name the brief first'); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const read = projectText(root, file);
  if (read.error) { check.unmeasured(read.error); return done(); }
  const all = sections(read.text);
  if (!all.length) { check.unmeasured(`${file} has no headings`); return done(); }
  for (const [name, title] of PARTS) {
    const here = all.filter((s) => title.test(s.title));
    if (!here.length) check.find('part-missing', `${file} has no part "${name}"`);
    else if (here.every((s) => !s.items.length)) check.find('part-empty', `${file}:${here[0].line} the part "${name}" is empty`);
    if (name === 'evidence') for (const item of here.flatMap((s) => s.items)) checkEvidence(check, file, item, root);
  }
  for (const s of all) {
    const evidence = PARTS[1][1].test(s.title);
    for (const item of s.items) if (LAW.test(item.text) && !(evidence && QUOTED.test(item.text))) check.find('says-what-a-law-requires', `${file}:${item.line} says what a law asks for or allows: quote it in the evidence, with its source, or ask a lawyer`);
  }
  check.fact(`${all.length} heading(s) read`);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
