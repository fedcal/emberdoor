/** REQ-K410B-022: an insight rests on words that several people said, where it says they said them. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { project } from './helpers.mjs';

const T1 = 'Interview one\n[00:01:10] I gave up at the\nthird field.\n[00:02:00] Then I called my sister Giulia.\n';
const T2 = 'Interview two\nThe third field made no sense to me.\n';
const STUDY = {
  plan: { question: 'Where do people stop?', method: 'Interviews', participants: 2, participantsWhy: 'A first look', consentRecord: 'consents.md', writtenOn: '2026-12-01' },
  sessions: [{ participant: 'P1', on: '2026-12-02', transcript: 'p1.md' }, { participant: 'P2', on: '2026-12-03', transcript: 'p2.md' }],
  insights: [{ id: 'I-1', text: 'People stop at the third field', excerpts: [{ participant: 'P1', time: '00:01:10', quote: 'I gave up at the third field.' }, { participant: 'P2', line: 2, quote: 'The third field made no sense' }] }],
};
const MIN = { research: { insights: { minExcerpts: 2, minParticipants: 2 } } };
const run = (change = {}, { config = MIN, files = {} } = {}) => project({ files: { 'p1.md': T1, 'p2.md': T2, 'consents.md': 'signed', 's.json': JSON.stringify({ ...STUDY, ...change }), ...files }, config }).script('insight-lint.mjs', 's.json');
const rules = (r) => [...new Set(r.findings.map((f) => f.rule))].sort();
const [ONE, TWO] = STUDY.insights[0].excerpts;
const insight = (...excerpts) => ({ insights: [{ ...STUDY.insights[0], excerpts }] });

test('two people, words found by time and by line: exit 0', () => {
  assert.deepEqual([run().code, run().findings], [0, []]);
});

test('one participant when the minimum is two exits 1', () => {
  assert.deepEqual(rules(run(insight(ONE, { participant: 'P1', line: 4, quote: 'Then I called' }))), ['too-few-participants']);
  assert.ok(rules(run(insight(TWO))).includes('too-few-excerpts'));
});

test('an excerpt that is not where it says exits 1, and its words are not printed', () => {
  for (const wrong of [{ ...TWO, line: 1 }, { ...TWO, quote: 'The third field was fine' }, { ...ONE, time: '00:02:00' }, { ...ONE, time: undefined }]) {
    const r = run(insight(wrong === ONE ? wrong : ONE, TWO, wrong));
    assert.deepEqual(rules(r), ['not-in-the-transcript'], JSON.stringify(wrong));
    assert.doesNotMatch(JSON.stringify(r), /third field|Giulia/);
  }
  assert.deepEqual(rules(run(insight(ONE, TWO, { participant: 'P9', line: 1, quote: 'x' }))), ['no-session']);
});

test('the plan comes first, with consents and codes in place of names', () => {
  assert.deepEqual(rules(run({ plan: { ...STUDY.plan, writtenOn: '2026-12-10' } })), ['plan-after-session']);
  assert.deepEqual(rules(run({ plan: { ...STUDY.plan, consentRecord: 'none.md' } })), ['no-consent-record']);
  const named = run({ sessions: [{ ...STUDY.sessions[0], participant: 'Maria Rossi' }, STUDY.sessions[1]], ...insight({ ...ONE, participant: 'Maria Rossi' }, TWO) });
  assert.deepEqual(rules(named), ['names-a-person']);
  assert.doesNotMatch(JSON.stringify(named), /Rossi/);
});

test('minimums nobody chose, a missing transcript or an empty study exit 2', () => {
  assert.equal(run({}, { config: {} }).code, 2);
  assert.equal(run({}, { files: { 'p1.md': null } }).code, 2);
  assert.equal(run({ insights: [] }).code, 2);
  assert.equal(project({ config: MIN }).script('insight-lint.mjs', 's.json').code, 2);
});
