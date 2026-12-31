/**
 * What the parity analyses declined is a requirement (ROADMAP M135, decision D84): every declined row has one id in
 * docs/requirements/parity-register.md, or names the requirement that covers it, and says what it runs under.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (...p) => fs.readFileSync(path.join(REPO, ...p), 'utf8').replace(/\r\n/g, '\n');
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim());
const register = read('docs', 'requirements', 'parity-register.md');
const section = register.slice(register.indexOf('\n## 7. What the analyses declined'));
/** The analyses that the section says it read: short name to file. */
const ANALYSES = Object.fromEntries([...section.matchAll(/^\| `([\w-]+)\.md` \((\w+)\) \|/gm)].map((m) => [m[2], m[1]]));
const PARTS = new Set(['engineering', 'commands']); // whose appendix numbers each part from 1

/** Every row whose verdict is DECLINE. A line of totals, and one of the weakness registers, has no such verdict of its own. */
function declined(short) {
  let part = '';
  return read('docs', 'research', 'parity', `${ANALYSES[short]}.md`).split('\n').flatMap((line) => {
    if (line.startsWith('#')) part = /^#+ (A\.\d+)/.exec(line)?.[1] ?? '';
    if (!line.startsWith('|')) return [];
    const c = cells(line);
    if (c.includes('GAP') || c.includes('EXISTS') || !c.some((x) => /^\**DECLINE\b/.test(x))) return [];
    if (/^W\d+$/.test(c[0]) || (short === 'commands' && !part)) return [];
    return [`${short} ${PARTS.has(short) ? `${part} ` : ''}${c[0]}`];
  });
}

const rows = section.split('\n').filter((l) => l.startsWith('| REQ-DECL-')).map(cells);
const covered = section.slice(section.indexOf('\n### 7.2'), section.indexOf('\n### 7.3')).split('\n').filter((l) => /^\| .* \| REQ-/.test(l)).map(cells);
const earlier = register.slice(0, register.indexOf('\n## 7. '));
const labels = section.slice(section.indexOf('\n### 7.3')).split('\n').filter((l) => l.startsWith('| `NEW-')).map(cells);
const all = Object.keys(ANALYSES).flatMap(declined);

describe('the declined rows of the seven analyses', () => {
  test('each has one place in the register, and the register names no other', () => {
    const placed = [...rows.flatMap((r) => r[2].split('; ')), ...covered.map((c) => c[1])];
    assert.equal(new Set(placed).size, placed.length, 'a row has two places');
    assert.deepEqual([...placed].sort(), [...all].sort());
  });
  test('no analysis with declined rows is left out', () => {
    const elsewhere = ['graphify.md']; // its declined rows are requirements already (M109, D32)
    const files = fs.readdirSync(path.join(REPO, 'docs', 'research', 'parity')).filter((f) => f.endsWith('.md') && /\| \**DECLINE\b/.test(read('docs', 'research', 'parity', f)));
    assert.deepEqual(files.filter((f) => !elsewhere.includes(f)).sort(), Object.values(ANALYSES).map((f) => `${f}.md`).sort());
  });
  test('the count that is printed is the count of the rows', () => {
    assert.equal(Number(/\*\*(\d+) rows are declined\*\*/.exec(section)[1]), all.length);
    for (const short of Object.keys(ANALYSES)) assert.ok(section.includes(`(${short}) | ${declined(short).length} |`), short);
    assert.ok(section.includes(`**${rows.length} requirements**`));
  });
  test('ids are given once and in order; what covers a row exists', () => {
    rows.forEach((r, i) => assert.equal(r[0], `REQ-DECL-${String(i + 1).padStart(3, '0')}`));
    for (const c of covered) assert.ok(earlier.includes(`| ${c[2]} |`), c[2]);
  });
  test('each names its pillar, its limit, its criteria and its home', () => {
    const milestones = new Set([...read('ROADMAP.md').matchAll(/^#### (M\d+) /gm)].map((m) => m[1]));
    const groups = new Set(labels.map((l) => l[0].replaceAll('`', '')));
    for (const [id, item, , why, limit, criteria, home] of rows) {
      assert.ok(item, id);
      assert.match(why, /^(evidence over claims|mechanisms over prompts|no data leaving the machine|none of the three: scope, value or timing): \S/, id);
      assert.match(limit, /^off by default, on per project/, id);
      assert.match(criteria, /^none stated: to `requirements-analyst`$/, `${id}: a criterion needs its source`);
      const group = /^none yet: `(NEW-[A-Z]+)`/.exec(home)?.[1];
      assert.ok(milestones.has(home) || groups.has(group) || /^(exists: `|none: a file of the source)/.test(home), `${id}: ${home}`);
    }
    for (const [label, , count] of labels) assert.equal(rows.filter((r) => r[6].includes(label)).length, Number(count), label);
  });
  test('money waits for a confirmation, sending for consent, and scraping says what was not checked', () => {
    for (const [id, , , , limit, , home] of rows) {
      if (home.includes('NEW-MONEY')) assert.match(limit, /waits for a confirmation \(D51\)/, id);
      if (home.includes('NEW-SCRAPE')) assert.ok(/sends or asks outside/.test(limit) && /terms and law/.test(limit), id);
    }
  });
  for (const loc of ['en', 'it']) {
    test(`${loc}: the limits page lists each one as not yet, until it is built`, () => {
      const page = read('site', 'src', 'content', 'docs', loc, 'start', 'limits.md');
      const at = page.indexOf(loc === 'en' ? '\n### Not yet: what the analyses declined' : '\n### Non ancora: ciò che le analisi avevano rifiutato');
      assert.notEqual(at, -1);
      const list = page.slice(at, page.indexOf('\n## ', at));
      const listed = [...list.matchAll(/\((\d{3})\)(?=, | \|)/g)].map((m) => `REQ-DECL-${m[1]}`);
      assert.deepEqual(listed.sort(), rows.filter((r) => !r[6].startsWith('exists')).map((r) => r[0]));
      assert.ok(list.includes(`**${loc === 'en' ? 'The' : 'I'} ${listed.length} `));
      for (const l of labels) assert.ok(list.includes(l[0]), l[0]);
    });
  }
});
