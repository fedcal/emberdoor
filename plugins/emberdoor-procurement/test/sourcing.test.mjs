/** REQ-CONS-STRAT-034: criteria first, offers after, and a must is a must. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { description, project } from './helpers.mjs';

const IDS = ['sourcing-events', 'sourcing-criteria', 'quotes', 'quote-scores'];
const ROWS = Object.fromEntries(IDS.map((id) => [id, description(id).example]));
const change = (id, i, patch) => ({ [id]: ROWS[id].map((r, n) => (n === i ? { ...r, ...patch } : r)) });
const run = (over = {}) => project({ rows: { ...ROWS, ...over } }).script('sourcing-lint.mjs', '--on', '2026-12-31');
const rules = (r) => [...new Set(r.findings.map((f) => f.rule))];
const DECIDED = { state: 'decided', chosen: 'mail-a', totalCost: 'https://example.org/tco', decidedBy: 'Ada Example', why: 'It is easier to leave' };

test('two offers after the criteria, scored on each one, pass', () => {
  const r = run(change('sourcing-events', 0, DECIDED));
  assert.deepEqual([r.code, r.findings, r.unmeasured], [0, [], []]);
  assert.match(r.facts.join('\n'), /mail-a {2}7\.30 of 10[\s\S]*mail-b {2}7\.90 of 10/);
});

test('an offer before the criteria, one offer with no reason, a must that is not met', () => {
  assert.deepEqual(rules(run(change('quotes', 0, { receivedAt: '2026-11-30T10:00:00Z' }))), ['criteria-after-quotes']);
  const single = { quotes: ROWS.quotes.slice(0, 1), 'quote-scores': ROWS['quote-scores'].slice(0, 3) };
  assert.deepEqual(rules(run(single)), ['single-source-unexplained']);
  assert.equal(run({ ...single, ...change('sourcing-events', 0, { singleSourceReason: 'The only one in the country' }) }).code, 0);
  assert.deepEqual(rules(run({ ...change('sourcing-events', 0, DECIDED), ...change('quote-scores', 0, { met: false }) })), ['must-not-met']);
});

test('a missing score, a choice with no reason, weights that do not add up', () => {
  assert.deepEqual(rules(run({ 'quote-scores': ROWS['quote-scores'].slice(1) })), ['not-scored']);
  assert.deepEqual(rules(run(change('sourcing-events', 0, { ...DECIDED, totalCost: undefined }))), ['sourcing-events/choice-not-explained']);
  assert.deepEqual(rules(run(change('sourcing-criteria', 1, { weightPercent: 60 }))), ['sourcing-criteria/weights-do-not-add-up']);
});

test('REQ-CONS-STRAT-034: a chosen supplier of personal data with no agreement exits 1', () => {
  const chosen = (patch) => run({ ...change('sourcing-events', 0, DECIDED), ...change('quotes', 0, patch) });
  const bad = chosen({ personalData: true });
  assert.deepEqual([bad.code, rules(bad)], [1, ['no-dpa-review']]);
  assert.match(bad.findings[0].message, /privacy-engineer/);
  assert.equal(chosen({ personalData: true, dataAgreement: 'https://example.org/dpa' }).code, 0);
  assert.equal(chosen({ personalData: false }).code, 0);
  assert.equal(run({ ...change('sourcing-events', 0, DECIDED), ...change('quotes', 1, { personalData: true }) }).code, 0, 'an offer nobody chose');
  assert.deepEqual(rules(chosen({ personalData: undefined })), ['quotes/missing-field'], 'nobody asked: said, not assumed');
});

test('a missing register is 2, never 0', () => {
  assert.equal(run({ quotes: undefined }).code, 2);
  assert.equal(project({}).script('sourcing-lint.mjs').code, 2);
});
