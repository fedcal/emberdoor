/** The days of the EU AI Act: the eu pack of emberdoor-legal writes them in its sentences, std-ai in `changes`. They must agree. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { PLUGIN, read } from './search.mjs';

const eu = read(path.join(PLUGIN, '..', 'emberdoor-legal', 'packs', 'eu.json'));
const ai = read(path.join(PLUGIN, 'packs', 'std-ai.json'));
const act = eu.controls.filter((c) => c.controlId.startsWith('eu-aiact-'));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY = new RegExp(`(?<!before )\\b(\\d{1,2}) (${MONTHS.join('|')}) (\\d{4})|\\(?(Art\\. 11[13](?:\\(\\d\\)|, point \\([a-d]\\))?)`, 'g');
const iso = (d, m, y) => `${y}-${String(MONTHS.indexOf(m) + 1).padStart(2, '0')}-${d.padStart(2, '0')}`;

/**
 * Every day a sentence names, apart from one that only says which systems a rule is about ("before 2 August 2027"), with the rule of Art. 111 or 113 that sets it: the first one named after the day, else
 * the last one before it. "Art. 111(4) 2026-12-02".
 */
function rules(text) {
  const parts = [...text.matchAll(DAY)].map((m) => (m[4] ? { rule: m[4] } : { day: iso(m[1], m[2], m[3]) }));
  return parts.flatMap((p, i) => (p.day ? [`${(parts.slice(i).find((x) => x.rule) ?? parts.slice(0, i).findLast((x) => x.rule))?.rule} ${p.day}`] : []));
}
const inChanges = (changes) => changes.map((c) => `${/^Art\. 11[13](?:\(\d\)|, point \([a-d]\))?/.exec(c.description)?.[0]} ${c.date}`);
const unique = (list) => [...new Set(list)].sort();
const agree = (controls, changes) => assert.deepEqual(unique(controls.flatMap((c) => rules(c.requirement))), unique(inChanges(changes)));

test('eu.json and std-ai name the same days, each under the same rule of the Act', () => {
  agree(act, ai.changes);
});

/**
 * Read in Art. 111 and 113 of CELEX 02024R1689-20260727: on 25 December 2026 at the Publications Office, where it was the newest consolidated
 * version listed, and all of it again on 31 December 2026 on EUR-Lex, when Art. 111(1) and Art. 113, point (d), were added.
 */
const READ = [
  'Art. 111(1) 2030-12-31', 'Art. 111(2) 2030-08-02', 'Art. 111(3) 2027-08-02', 'Art. 111(4) 2026-12-02', 'Art. 113 2026-08-02', 'Art. 113, point (a) 2025-02-02',
  'Art. 113, point (a) 2026-12-02', 'Art. 113, point (b) 2025-08-02', 'Art. 113, point (c) 2027-12-02', 'Art. 113, point (c) 2028-08-02',
  'Art. 113, point (d) 2026-07-27',
];

const EUR_LEX = 'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02024R1689-20260727';

test('both name the days read in the consolidated text', () => {
  assert.deepEqual(unique(inChanges(ai.changes)), READ);
  const later = ai.changes.filter((c) => /^Art\. (111\(1\)|113, point \(d\))/.test(c.description));
  assert.equal(later.length, 2);
  for (const c of ai.changes) assert.deepEqual([c.source, c.sourceDate], later.includes(c) ? [EUR_LEX, '2026-12-31'] : ['https://publications.europa.eu/resource/celex/02024R1689-20260727', '2026-12-25']);
  for (const { pack } of [eu, ai]) assert.equal(pack.sources.find((s) => s.url === EUR_LEX)?.checkedOn, '2026-12-31', pack.id);
});

test('every paragraph of Art. 111 and every point of Art. 113 has its day, and Art. 111(1) says which systems it is about', () => {
  const named = new Set(unique(act.flatMap((c) => rules(c.requirement))).map((r) => r.slice(0, -11)));
  assert.deepEqual([...named], ['Art. 111(1)', 'Art. 111(2)', 'Art. 111(3)', 'Art. 111(4)', 'Art. 113', 'Art. 113, point (a)', 'Art. 113, point (b)', 'Art. 113, point (c)', 'Art. 113, point (d)']);
  for (const text of [act.find((c) => c.controlId === 'eu-aiact-classification').requirement, ai.changes.find((c) => c.date === '2030-12-31').description]) assert.match(text, /Annex X.*before 2 August 2027/);
});

/** The days that say which systems a rule is about, read in the same places as the days above. */
const ABOUT = { 'Art. 111(1)': '2027-08-02', 'Art. 111(3)': '2025-08-02', 'Art. 111(4)': '2026-08-02' };
const BEFORE = new RegExp(`before (\\d{1,2}) (${MONTHS.join('|')}) (\\d{4})`, 'g');
const daysBefore = (text) => [...text.matchAll(BEFORE)].map((m) => iso(m[1], m[2], m[3]));
/** "Art. 111(4) 2026-08-02" for each such day, under the rule that the sentence names first after it, or that opens it. */
const about = (text) => [...text.matchAll(BEFORE)].map((m) => `${/^Art\. 111\(\d\)/.exec(text)?.[0] ?? /Art\. 111\(\d\)/.exec(text.slice(m.index))?.[0]} ${iso(m[1], m[2], m[3])}`);
const aboutAll = (controls, changes) => {
  assert.deepEqual(unique(changes.flatMap((c) => about(c.description))), Object.entries(ABOUT).map((e) => e.join(' ')));
  for (const a of controls.flatMap((c) => about(c.requirement))) assert.equal(a.slice(12), ABOUT[a.slice(0, 11)], a);
};

test('a "before <day>" is the one of the Act, for every rule that has one', () => {
  aboutAll(act, ai.changes);
  for (const day of Object.values(ABOUT)) {
    const moved = ai.changes.map((c) => ({ ...c, description: daysBefore(c.description).includes(day) ? c.description.replace(/before (\d+)/, 'before 1$1') : c.description }));
    assert.throws(() => aboutAll(act, moved), day);
  }
  assert.throws(() => aboutAll(act.map((c) => ({ ...c, requirement: c.requirement.replace('before 2 August 2027', 'before 2 August 2028') })), ai.changes));
});

test('a day that differs in either pack, or that only one of them has, is noticed', () => {
  const moved = act.map((c) => ({ ...c, requirement: c.requirement.replaceAll('2 December 2027', '2 August 2027') }));
  assert.throws(() => agree(moved, ai.changes));
  assert.throws(() => agree(act, ai.changes.slice(1)));
  assert.throws(() => agree(act, ai.changes.map((c) => (c.date === '2030-08-02' ? { ...c, date: '2030-12-31' } : c))));
  assert.throws(() => agree(act.filter((c) => c.controlId !== 'eu-aiact-gpai'), ai.changes));
});
