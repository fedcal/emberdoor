// The same classes of defect the review found, looked for in the other checks.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { put, run, tmp } from './helpers.mjs';

const at = (script, files, ...args) => {
  const dir = tmp();
  for (const [name, body] of Object.entries(files)) put(dir, name, body);
  return run(script, [...args, '--root', dir]);
};
const is = (r, code, text) => { assert.equal(r.code, code, r.out + r.err); if (text) assert.match(r.out, text); };

test('an expiry written another way is not read as still running', () => {
  const rights = (expires) => ({ '.emberdoor/registers/asset-rights.json': { rows: [{ file: 'a.png', channels: ['linkedin'], expires }] }, 'content-calendar.csv': 'channel,asset\nlinkedin,a.png\n' });
  is(at('check-assets.mjs', rights('2099-01-01')), 0);
  is(at('check-assets.mjs', rights('31/12/2025')), 2, /31\/12\/2025/);
});

test('a consent basis that says there is none is no basis', () => {
  const profile = { '.emberdoor/compliance/profile.json': { facts: { 'markets.eu': true } } };
  const segment = { id: 's1', rule: 'r', size: 2, sizeSource: 'x', sizeOn: '2026-12-01', grade: 'B', mailing: true };
  for (const consentBasis of ['none', 'N/A', 'TBD', '-']) {
    is(at('check-segments.mjs', { ...profile, 'marketing/segments.json': { segments: [{ ...segment, consentBasis }] } }), 1, /no consent basis/);
    is(at('check-contacts.mjs', { 'c.csv': `source,sourceDate,basis\nform,2026-12-01,${consentBasis}\n` }, 'c.csv'), 1, /no basis/);
  }
  const message = { id: 'm', trigger: 't', segment: 's', consentBasis: 'none', template: 't.md', claimLedger: 't.md', frequencyCap: '1', stop: 'x', owner: 'Ada' };
  is(at('check-lifecycle.mjs', { ...profile, 't.md': 'x', 'marketing/lifecycle.json': { messages: [message] } }), 1, /no consent basis/);
});
