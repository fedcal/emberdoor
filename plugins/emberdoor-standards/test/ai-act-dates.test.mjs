/** The days of the EU AI Act: the eu pack of emberdoor-legal writes them in its sentences, std-ai in `changes`. They must agree. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { PLUGIN, read } from './search.mjs';

const eu = read(path.join(PLUGIN, '..', 'emberdoor-legal', 'packs', 'eu.json'));
const ai = read(path.join(PLUGIN, 'packs', 'std-ai.json'));
const act = eu.controls.filter((c) => c.controlId.startsWith('eu-aiact-'));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY = new RegExp(`(\\d{1,2}) (${MONTHS.join('|')}) (\\d{4})|\\(?(Art\\. 11[13](?:\\(\\d\\)|, point \\([a-d]\\))?)`, 'g');
const iso = (d, m, y) => `${y}-${String(MONTHS.indexOf(m) + 1).padStart(2, '0')}-${d.padStart(2, '0')}`;

/**
 * Every day a sentence names, with the rule of Art. 111 or 113 that sets it: the first one named after the day, else
 * the last one before it. "Art. 111(4) 2026-12-02".
 */
function rules(text) {
  const parts = [...text.matchAll(DAY)].map((m) => (m[4] ? { rule: m[4] } : { day: iso(m[1], m[2], m[3]) }));
  return parts.flatMap((p, i) => (p.day ? [`${(parts.slice(i).find((x) => x.rule) ?? parts.slice(0, i).findLast((x) => x.rule))?.rule} ${p.day}`] : []));
}
/** A day that only says which systems a rule is about ("before 2 August 2026") is a day of the text and not a rule of its own. */
const inChanges = (changes) => changes.map((c) => `${/^Art\. 11[13](?:\(\d\)|, point \([a-d]\))?/.exec(c.description)?.[0]} ${c.date}`);
const unique = (list) => [...new Set(list)].sort();
const agree = (controls, changes) => assert.deepEqual(unique(controls.flatMap((c) => rules(c.requirement))), unique(inChanges(changes)));

test('eu.json and std-ai name the same days, each under the same rule of the Act', () => {
  agree(act, ai.changes);
});

/** Read on 25 December 2026 in Art. 111 and 113 of CELEX 02024R1689-20260727, the newest consolidated version the Publications Office lists. */
const READ = [
  'Art. 111(2) 2030-08-02', 'Art. 111(3) 2027-08-02', 'Art. 111(4) 2026-12-02', 'Art. 113 2026-08-02', 'Art. 113, point (a) 2025-02-02',
  'Art. 113, point (a) 2026-12-02', 'Art. 113, point (b) 2025-08-02', 'Art. 113, point (c) 2027-12-02', 'Art. 113, point (c) 2028-08-02',
];

test('both name the days read in the consolidated text', () => {
  assert.deepEqual(unique(inChanges(ai.changes)), READ);
  for (const c of ai.changes) assert.deepEqual([c.source, c.sourceDate], ['https://publications.europa.eu/resource/celex/02024R1689-20260727', '2026-12-25']);
});

test('a day that differs in either pack, or that only one of them has, is noticed', () => {
  const moved = act.map((c) => ({ ...c, requirement: c.requirement.replaceAll('2 December 2027', '2 August 2027') }));
  assert.throws(() => agree(moved, ai.changes));
  assert.throws(() => agree(act, ai.changes.slice(1)));
  assert.throws(() => agree(act, ai.changes.map((c) => (c.date === '2030-08-02' ? { ...c, date: '2030-12-31' } : c))));
  assert.throws(() => agree(act.filter((c) => c.controlId !== 'eu-aiact-gpai'), ai.changes));
});
