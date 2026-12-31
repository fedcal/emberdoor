import assert from 'node:assert/strict';
import { test } from 'node:test';

import { put, run, tmp } from './helpers.mjs';

const HEAD = 'date,slot,channel,owner,status,asset,text,sponsored,disclosure';
const row = (over = {}) => Object.values({ date: '2027-01-10', slot: '09:00', channel: 'linkedin', owner: 'Ada', status: 'scheduled', asset: 'a.png', text: 'Hello', sponsored: 'no', disclosure: '', ...over }).join(',');
const check = (rows, config = { channelLimits: { linkedin: 10 } }) => {
  const dir = tmp();
  put(dir, '.emberdoor/config.json', { marketing: config });
  if (rows) put(dir, 'content-calendar.csv', `${HEAD}\n${rows.join('\n')}\n`);
  return run('check-calendar.mjs', ['--root', dir, '--on', '2026-12-31']);
};
const is = (r, code, text) => { assert.equal(r.code, code, r.out + r.err); if (text) assert.match(r.out, text); };

test('each of the five calendar checks finds its own defect', () => {
  is(check([row()]), 0);
  is(check([row({ owner: '' })]), 1, /\[complete\] no owner/);
  is(check([row({ asset: '' })]), 1, /\[complete\] no asset/);
  is(check([row({ date: '2026-12-30' })]), 1, /\[past-scheduled\]/);
  is(check([row({ date: '2026-12-30', status: 'published' })]), 0);
  is(check([row(), row({ text: 'Two' })]), 1, /\[collision\]/);
  is(check([row({ sponsored: 'yes' })]), 1, /\[disclosure\]/);
  is(check([row({ sponsored: 'yes', disclosure: 'yes' })]), 0);
  is(check([row({ text: 'A longer text' })]), 1, /\[length\] 13 characters/);
});

test('no calendar, no columns or no limit is not measured', () => {
  is(check(null), 2);
  is(check([row({ channel: 'blog' })], {}), 2, /channelLimits/);
  const dir = tmp();
  put(dir, 'content-calendar.csv', 'date\n2027-01-01\n');
  is(run('check-calendar.mjs', ['--root', dir]), 2, /no column/);
});
