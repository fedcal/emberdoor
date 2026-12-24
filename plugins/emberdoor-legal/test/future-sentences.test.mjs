/**
 * No sentence of the packs and of the legal pages may speak of a day as future once that day has come.
 *
 * "Applies from 1 January 2027" is true before and after that day. "Not yet" and "on a date set by cabinet order, at the
 * latest ..." stop being true, and nothing else in the repository notices. Sentences are chosen by their words, not by
 * their day, so that a sentence cannot leave the search on the very day it becomes false.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const TODAY = new Date().toISOString().slice(0, 10);

const MONTHS = [
  'january february march april may june july august september october november december',
  'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre',
].map((names) => names.split(' '));
const DAY = new RegExp(`(\\d{1,2})°? (${MONTHS.flat().join('|')}) (20\\d\\d)`, 'gi');
/** Words that place something in the reader's present or future. */
const FUTURE = new RegExp([
  String.raw`\b(yet|now|upcoming|is being enforced)\b`,
  String.raw`\bon a date (to be )?set by\b`,
  String.raw`\b(is|are) (due|expected|set) to (start|apply)\b`,
  String.raw`\bwill (start|apply|begin|enter|come|take)\b`,
  String.raw`\b(non|non è|non sono) ancora\b`,
  String.raw`\b(oggi|attualmente|finora)\b`,
  String.raw`\b(entrerà|entreranno|si applicherà|si applicheranno)\b`,
  String.raw`\bin una data (stabilita|fissata) da`,
].join('|'), 'i');
const SINCE = new RegExp(`\\bsince ${DAY.source}`, 'gi');

const iso = (match) => {
  const month = MONTHS.map((names) => names.indexOf(match[2].toLowerCase())).find((i) => i >= 0) + 1;
  return `${match[3]}-${String(month).padStart(2, '0')}-${match[1].padStart(2, '0')}`;
};
const days = (text) => [...text.matchAll(DAY)].map(iso);
const sentences = (text) => text.split(/\n(?=[|#\n-])|(?<=[.;|])\s+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);

/** Sentences that are wrong on `today`: the future day has come, or no day is given and nobody can measure it. */
function stale(text, today) {
  return sentences(text).flatMap((sentence) => {
    const early = [...sentence.matchAll(SINCE)].map(iso).filter((d) => d > today);
    if (early.length) return [{ why: `says "since" of ${early[0]}, which has not come`, sentence }];
    if (!FUTURE.test(sentence)) return [];
    const given = days(sentence);
    if (!given.length) return [{ why: 'speaks of the future or of the present and gives no day', sentence }];
    const gone = given.filter((d) => d <= today).sort();
    return gone.length ? [{ why: `speaks of the future, and ${gone[0]} has come`, sentence }] : [];
  });
}

const packs = readdirSync(new URL('plugins/emberdoor-legal/packs/', root)).filter((f) => f.endsWith('.json'));
/** Every text of a pack on its own line; the agent tables of the pages are generated from other files. */
const packText = (file) => {
  const { pack, controls } = JSON.parse(read(`plugins/emberdoor-legal/packs/${file}`));
  return [pack.scope, pack.verificationRequired, ...(pack.sources ?? []).map((s) => s.note ?? ''),
    ...controls.flatMap((c) => [c.instrument, c.requirement, ...c.evidenceHints])].join('\n\n');
};
const dutyTables = (language) => {
  const page = read(`site/src/content/docs/${language}/plugins/legal.md`);
  const [start, end] = language === 'en' ? ['### EU duties', '### Pack format'] : ['### Obblighi UE', '### Formato del pacchetto'];
  assert.ok(page.includes(start) && page.indexOf(end) > page.indexOf(start), `${language}: the tables of duties moved`);
  return page.slice(page.indexOf(start), page.indexOf(end));
};
const TEXTS = {
  ...Object.fromEntries(packs.map((f) => [f, packText(f)])),
  'criteria-mapping.md': read('plugins/emberdoor-legal/skills/accessibility-statement/references/criteria-mapping.md'),
  'en/plugins/legal.md': dutyTables('en'),
  'it/plugins/legal.md': dutyTables('it'),
};
const wrongOn = (today) => Object.entries(TEXTS).flatMap(([file, text]) => stale(text, today).map((s) => `${file}: ${s.why}: ${s.sentence}`));

test('a sentence about the future is caught on its day, in English and in Italian, and one without a day at once', () => {
  const cases = [
    ['entities first listed in 2026: **not yet**, reports from 1 January 2027 and measures by 31 July 2027', '2027-01-01'],
    ['soggetti elencati nel 2026: **non ancora**, notifiche dal 1° gennaio 2027', '2027-01-01'],
    ["Not applicable yet: from 13 May 2027, the government's own reading", '2027-05-13'],
    ['it adds exceptions on a date set by cabinet order, at the latest 16 July 2028', '2028-07-16'],
  ];
  for (const [text, day] of cases) {
    const eve = new Date(Date.parse(day) - 864e5).toISOString().slice(0, 10);
    assert.deepEqual(stale(text, eve), [], text);
    assert.equal(stale(text, day).length, 1, text);
    assert.equal(stale(text, '2040-01-01').length, 1, 'it must stay caught after its day');
  }
  assert.match(stale('Applies from 11 December 2027; until that day it is not applicable yet.', '2026-12-24')[0].why, /gives no day/);
  assert.match(stale('It applies since 1 January 2027.', '2026-12-31')[0].why, /has not come/);
  assert.deepEqual(stale('Applies from 1 January 2027; before that day nothing missing is a gap.', '2030-01-01'), []);
});

test('no sentence of the packs and of the pages speaks of a day as future after that day has come', () => {
  assert.deepEqual(wrongOn(TODAY), [], 'read the law again, then write what is true from that day on');
});

test('the texts are true on every start day they name, and only the date set by the Japanese government is open', () => {
  for (const [file, text] of Object.entries(TEXTS)) if (file !== 'global-baseline.json') assert.ok(days(text).some((d) => d > '2026-12-24'), `${file}: no later day found`);
  const open = '2028-07-16';
  const named = [...new Set(Object.values(TEXTS).flatMap(days))].filter((d) => d > '2026-12-24' && d < open).sort();
  assert.ok(named.includes('2027-01-01') && named.includes('2027-05-13'));
  for (const day of named) assert.deepEqual(wrongOn(day), [], day);
  const then = wrongOn(open);
  assert.equal(then.length, 3, then.join('\n'));
  for (const line of then) assert.match(line, /^(uk-apac-latam\.json|(en|it)\/plugins\/legal\.md): .*16 (July|luglio) 2028/);
});
