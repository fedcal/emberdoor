// The flow tripwire and the competitor register (ROADMAP M25; REQ-K410B-019, -021, REQ-ECCS-021).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { loadSchema, validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { put, run, tmp } from './helpers.mjs';

const project = (file, body, config = {}) => {
  const dir = tmp();
  put(dir, '.emberdoor/config.json', { marketing: config });
  if (body) put(dir, file, body);
  return dir;
};
const is = (r, code, text) => { assert.equal(r.code, code, r.out + r.err); if (text) assert.match(r.out, text); };

const flows = { flows: { signup: ['email', 'confirm'], cancel: ['open settings', 'cancel'] }, consents: [{ id: 'newsletter', checkedByDefault: false }], labels: ['No thanks', 'Keep my plan', 'No grazie'] };
const flow = (over, config, extra = []) => run('dark-pattern-check.mjs', ['--root', project('marketing/flows.json', { ...flows, ...over }, config), ...extra]);

test('flows: an honest one is clean, a longer way out is one finding and one signal', () => {
  is(flow({}), 0);
  const r = flow({ flows: { signup: ['email'], cancel: ['a', 'b', 'c'] } }, {}, ['--json']);
  assert.equal(r.code, 1, r.out);
  const out = JSON.parse(r.out);
  assert.equal(out.signals.length, 1);
  assert.equal(out.signals[0].suggestedOwner, 'emberdoor-legal');
  assert.deepEqual(validate(loadSchema('signal.v1').schema, out.signals[0]), []);
  assert.doesNotMatch(r.out.replace(/"notCovered".*$/m, ''), /illegal|non-compliant/i);
});

test('flows: a box ticked in advance and words that shame, in both languages and from the settings', () => {
  is(flow({ consents: [{ id: 'ads', checkedByDefault: true }] }), 1, /ticked in advance/);
  is(flow({ labels: ['No thanks, I don’t want to save money'] }), 1, /shame/);
  is(flow({ labels: ['Preferisco pagare di più'] }), 1, /shame/);
  is(flow({ labels: ['I hate deals'] }, { shamingPhrases: ['I hate deals'] }), 1, /shame/);
});

test('flows: what cannot be judged exits 2', () => {
  is(flow({ flows: { signup: ['a'] } }), 2);
  is(flow({ consents: [{ id: 'x' }] }), 2);
  is(run('dark-pattern-check.mjs', ['--root', project('marketing/flows.json', null)]), 2);
});

const claim = { competitor: 'Other', type: 'feature', claim: 'no export', source: 'https://example.com/docs', retrievedOn: '2026-12-01', grade: 'B' };
const rubric = { inclusion: 'tools that gate an agent', history: [{ at: '2026-12-01', weights: { gates: 2, price: 1 } }] };
const score = (competitor, dimension) => ({ competitor, dimension, score: 3, scoredOn: '2026-12-10', evidence: ['https://example.com/p'] });
const scores = [score('Other', 'gates'), score('Other', 'price'), score('Us', 'gates'), score('Us', 'price')];
const register = { own: 'Us', expiryDays: { default: 90 }, claims: [claim], rubric, scores };
const lint = (over) => run('competitor-lint.mjs', ['--on', '2026-12-31', '--root', project('marketing/competitors.json', { ...register, ...over })]);

test('register: each claim is dated, sourced, graded and not expired', () => {
  is(lint({}), 0, /bias controls read/);
  is(lint({ claims: [{ ...claim, retrievedOn: undefined }] }), 1, /no retrieval date/);
  is(lint({ claims: [{ ...claim, source: 'their site' }] }), 1, /no source address/);
  is(lint({ claims: [{ ...claim, grade: 'tbd' }] }), 1, /no evidence grade/);
  is(lint({ claims: [{ ...claim, retrievedOn: '2026-09-01' }] }), 1, /expired on 2026-11-30/);
  is(lint({ expiryDays: {} }), 2, /no expiry/);
  is(lint({ claims: [], scores: [] }), 2);
});

test('register: the bias controls of a scoring', () => {
  is(lint({ scores: [{ ...scores[0], evidence: [] }, ...scores.slice(1)] }), 1, /unsupported/);
  is(lint({ scores: scores.slice(0, 3) }), 1, /Us, price: not scored/);
  is(lint({ rubric: { ...rubric, inclusion: undefined } }), 1, /who is compared/);
  is(lint({ rubric: { ...rubric, history: [{ at: '2026-12-20', weights: rubric.history[0].weights }] } }), 1, /after the first score/);
  is(lint({ rubric: { ...rubric, history: [...rubric.history, { at: '2026-12-20', weights: { gates: 9, price: 1 } }] } }), 0, /weights changed on 2026-12-20/);
  is(lint({ rubric: { inclusion: 'x' } }), 1, /no dated weights/);
});
