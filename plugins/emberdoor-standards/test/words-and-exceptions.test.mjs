/** No word near a withdrawn edition removes a finding. Only an exception a person wrote does. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { DAY, OLD, example, folder, search, searchIn, start } from './search.mjs';

const X = 'EXAMPLE 1:2015';
const Y = 'EXAMPLE 1:2024';

/* ---------------------------------------------------------------- words */

const SPEAKS_OF_IT = [
  `We follow ${X}, withdrawn in 2022.`,
  `Certification to ${X} was withdrawn by the auditor in May.`,
  `Consent given under ${X} is withdrawn by e-mail.`,
  `The project to move from ${X} to ${Y} was cancelled.`,
  `Customers can choose anything from ${X} to ${Y}.`,
  `We moved from ${X} to ${Y} in May.`,
  `Supplier A: ${Y}. We follow ${X}, consent may be withdrawn.`,
  `la certificazione ${X} \u00e8 stata ritirata dal cliente.`,
  `${X} was withdrawn.`,
  `${X} is not withdrawn and we follow it.`,
  `${X} was replaced by another text.`,
  `${X} \u00e8 stata sostituita.`,
  `| ${X} | withdrawn | 2024 |`,
];
const SAYS_NOTHING = [
  `${X} compliant`,
  `${X}/Cor 1 and ${X}(E)`,
  `We are ${X}-certified.`,
  `We follow ${X}.\nConsent can be withdrawn.`,
  `standard: ${X}\nwithdrawn: false`,
];
for (const [texts, withWords] of [[SPEAKS_OF_IT, true], [SAYS_NOTHING, false]]) {
  for (const text of texts) {
    test(`1, ${withWords ? 'with words to read' : 'plain'}: ${JSON.stringify(text)}`, () => {
      const r = search({ 'a.md': text });
      assert.deepEqual([r.exit, r.findings.map((f) => f.withWords)], [1, [withWords]]);
    });
  }
}

test('the two groups are printed apart, and both count', () => {
  const r = start(folder({ 'a.md': OLD, 'b.md': `${X} was withdrawn.` }));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^withdrawn: a\.md:1 cites EXAMPLE 1:2015; the newer edition is EXAMPLE 1:2024$/m);
  assert.match(r.stdout, /^withdrawn, cited together with words of withdrawal, read them: b\.md:1 cites EXAMPLE 1:2015/m);
  assert.match(r.stdout, /2 finding\(s\)/);
});

/* ----------------------------------------------------------- exceptions */

const GATE = 'old-edition:example-1-2015';
const good = { gate: GATE, reason: 'The contract of 2016 names this edition', expires: '2027-01-31' };
const PLACE = '.emberdoor/overrides.json';
const withFile = (value, files = { 'a.md': OLD }) => folder({ ...files, [PLACE]: typeof value === 'string' ? value : JSON.stringify({ overrides: value }) });

test('an exception with the edition, a reason and a last day excuses it, and that is said last', () => {
  const root = withFile([good], { 'a.md': OLD, 'b.md': `${X} was withdrawn.` });
  const r = searchIn(root);
  assert.deepEqual([r.exit, r.findings, r.excused.map((e) => [e.file, e.reason, e.expires])],
    [0, [], [['a.md', good.reason, good.expires], ['b.md', good.reason, good.expires]]]);
  const { stdout } = start(root);
  assert.match(stdout, /^excused by hand: a\.md:1 cites EXAMPLE 1:2015: The contract of 2016 names this edition \(until 2027-01-31\)$/m);
  assert.match(stdout.trim().split('\n').at(-1), /0 finding\(s\), 0 not measured; excused by hand: 2$/);
  assert.equal(searchIn(root, { on: '2027-01-31' }).exit, 0, 'on its last day');
});

test('it excuses that edition only, and nothing that was not measured', () => {
  const gone = { ...example[1], id: 'gone', citedAs: ['EXAMPLE 1:1999'] };
  const r = searchIn(withFile([good], { 'a.md': `${OLD}EXAMPLE 1:1999` }), { rows: [...example, gone] });
  assert.deepEqual([r.exit, r.findings.map((f) => f.id), r.excused.length], [1, ['gone'], 1]);
  assert.equal(searchIn(withFile([good], { 'a.md': OLD, 'p.bin': '\x00' })).exit, 2);
});

const USELESS = {
  'past its last day': [{ ...good, expires: '2026-12-23' }],
  'without a last day': [{ ...good, expires: undefined }],
  'with a last day that is none': [{ ...good, expires: 'never' }],
  'without a reason': [{ ...good, reason: ' ' }],
  'for an edition the list does not hold': [{ ...good, gate: 'old-edition:example-1-2016' }],
  'for an edition that is not withdrawn': [{ ...good, gate: 'old-edition:example-1-2024' }],
  'behind an ended one, because the first entry wins': [{ ...good, expires: '2026-01-01' }, good],
};
for (const [what, entries] of Object.entries(USELESS)) {
  test(`an exception ${what} excuses nothing, and that is said`, () => {
    const root = withFile(entries);
    const r = searchIn(root);
    assert.deepEqual([r.exit, r.findings.length, r.excused, r.unusedExceptions.length], [1, 1, [], 1]);
    assert.match(start(root).stdout, /^exception not used: old-edition:example-1-20/m);
  });
}

test('for every edition at once, or in a place that is not the file, there is no exception', () => {
  assert.equal(searchIn(withFile([{ ...good, gate: 'old-edition' }, { ...good, gate: 'old-edition:*' }])).exit, 1);
  assert.equal(search({ 'a.md': `${OLD}<!-- ${GATE} ${good.reason} -->`, 'docs/.emberdoor/overrides.json': JSON.stringify({ overrides: [good] }) }).exit, 1);
});

test('entries for the gates are left alone', () => {
  const r = searchIn(withFile([{ gate: 'git-push-force', reason: 'x', expires: '2027-01-01' }, null, 3], { 'a.md': 'ok' }));
  assert.deepEqual([r.exit, r.unusedExceptions], [0, []]);
});

test('a file of exceptions that cannot be read excuses nothing, and the answer is 2', (t) => {
  for (const text of ['{', '[]', '{"overrides":{}}']) {
    const r = searchIn(withFile(text));
    assert.deepEqual([r.exit, r.findings.length], [2, 1], text);
  }
  const outside = path.join(withFile([good]), PLACE);
  const root = folder({ 'a.md': OLD, '.emberdoor/x': '' });
  try { fs.symlinkSync(outside, path.join(root, PLACE), 'file'); } catch { return t.skip('this system refuses links'); }
  const r = searchIn(root);
  assert.deepEqual([r.exit, r.findings.length], [2, 1], 'a link that leads outside');
});

test('--on is the day an exception is judged on', () => {
  assert.equal(DAY <= good.expires, true);
  assert.equal(searchIn(withFile([good]), { on: '2027-02-01' }).exit, 1);
});
