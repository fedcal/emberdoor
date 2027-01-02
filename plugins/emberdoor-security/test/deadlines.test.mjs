/** When a notification falls due (ROADMAP M39): one table, from moments and the zone of the rule. Every case is invented. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { createCalendar, parseHolidays } from '../../emberdoor-core/lib/parse/index.mjs';
import { instant } from '../../emberdoor-core/lib/register-values.mjs';
import { dataProblems, judgeNotices, periodEnd } from '../lib/deadlines.mjs';

const DATA = JSON.parse(fs.readFileSync(new URL('../data/notification-deadlines.json', import.meta.url), 'utf8'));
const calendar = createCalendar(parseHolidays('# covers: 2026-2029\n2026-12-25\n2027-01-01\n2027-02-15\n2027-12-24\n').value);
const SEC = DATA.regimes.find((r) => r.id === 'sec');
const period = (id) => DATA.steps.find((s) => s.id === id).period;
const end = (start, what, rule = {}) => {
  const got = periodEnd(instant(start), what, { calendar, ...rule });
  return got.unmeasured ?? new Date(got.due).toISOString().replace('.000Z', 'Z');
};

test('one moment gives one deadline, however it is written', () => {
  const hours = period('gdpr-authority');
  const days = period('sec-8k');
  const month = { amount: 1, unit: 'months' };
  const rows = [
    // [the same moment in several forms, period, rule, deadline]
    ['hours', ['2026-12-29T09:00:00Z', '2026-12-29T10:00:00+01:00', '2026-12-29T04:00:00-05:00'], hours, {}, '2027-01-01T09:00:00Z'],
    ['hours over the change to summer time in Rome', ['2027-03-27T11:00:00Z', '2027-03-27T12:00:00+01:00'], hours, {}, '2027-03-30T11:00:00Z'],
    ['hours over the change to winter time in Rome', ['2027-10-30T10:00:00Z', '2027-10-30T12:00:00+02:00'], hours, {}, '2027-11-02T10:00:00Z'],
    ['hours over a leap day', ['2028-02-28T10:00:00Z'], hours, {}, '2028-03-02T10:00:00Z'],
    // The case of the review: 23 December at 21:00 in New York. Last day 30 December, half past five in the afternoon there.
    ['business days, late evening', ['2026-12-24T02:00:00Z', '2026-12-23T21:00:00-05:00', '2026-12-24T11:00:00+09:00'], days, SEC, '2026-12-30T22:30:00Z'],
    ['business days, morning', ['2026-12-23T14:00:00Z', '2026-12-23T09:00:00-05:00'], days, SEC, '2026-12-30T22:30:00Z'],
    ['business days over the year end and its holiday', ['2026-12-30T15:00:00Z', '2026-12-30T10:00:00-05:00'], days, SEC, '2027-01-06T22:30:00Z'],
    ['business days over the change to summer time in New York', ['2027-03-11T15:00:00Z', '2027-03-11T10:00:00-05:00'], days, SEC, '2027-03-17T21:30:00Z'],
    ['business days over the change to winter time in New York', ['2027-11-04T14:00:00Z', '2027-11-04T10:00:00-04:00'], days, SEC, '2027-11-10T22:30:00Z'],
    ['business days over a holiday on a Monday', ['2027-02-11T15:00:00Z'], days, SEC, '2027-02-18T22:30:00Z'],
    ['business days over a leap day', ['2028-02-28T15:00:00Z'], days, SEC, '2028-03-03T22:30:00Z'],
    // Form 8-K, General Instruction B.1: from a closed day the period begins on, and includes, the next business day.
    ['business days from a Saturday', ['2026-12-05T15:00:00Z'], days, SEC, '2026-12-10T22:30:00Z'],
    ['business days from a holiday', ['2026-12-25T15:00:00Z'], days, SEC, '2026-12-31T22:30:00Z'],
    ['a month', ['2026-12-15T10:00:00Z', '2026-12-15T11:00:00+01:00'], month, {}, '2027-01-15T10:00:00Z'],
    ['a month to a shorter one', ['2027-01-31T10:00:00Z'], month, {}, '2027-02-28T10:00:00Z'],
    ['a month to a leap February', ['2028-01-31T10:00:00Z'], month, {}, '2028-02-29T10:00:00Z'],
    // On the last evening of February in the Azores it is March in UTC. With no zone the earliest day counts.
    ['a month from an evening that is another day elsewhere', ['2027-02-28T23:30:00-01:00', '2027-03-01T00:30:00Z'], month, {}, '2027-03-29T00:30:00Z'],
    ['the same month in a known zone', ['2027-02-28T23:30:00-01:00', '2027-03-01T00:30:00Z'], month, { timeZone: 'Europe/Rome' }, '2027-03-31T23:30:00Z'],
    ['a month into summer time in a known zone', ['2027-03-15T11:00:00Z', '2027-03-15T12:00:00+01:00'], month, { timeZone: 'Europe/Rome' }, '2027-04-15T10:00:00Z'],
    ['a month to a shorter one, early in the day', ['2027-01-31T05:00:00Z'], month, {}, '2027-02-28T05:00:00Z'],
    ['a month to a shorter one in a known zone', ['2027-01-31T11:00:00Z'], month, { timeZone: 'Europe/Rome' }, '2027-02-28T11:00:00Z'],
    ['a month that ends hours after the clock went back', ['2027-10-07T16:00:00Z', '2027-10-07T12:00:00-04:00'], month, { timeZone: 'America/New_York' }, '2027-11-07T17:00:00Z'],
    ['a month that ends in the hour the clock skips', ['2027-02-28T01:30:00Z'], month, { timeZone: 'Europe/Rome' }, '2027-03-28T00:30:00Z'],
    ['a month that ends in the hour the clock repeats', ['2027-10-07T05:30:00Z', '2027-10-07T01:30:00-04:00'], month, { timeZone: 'America/New_York' }, '2027-11-07T05:30:00Z'],
  ];
  for (const [name, starts, what, rule, due] of rows) for (const start of starts) assert.equal(end(start, what, rule), due, `${name}: ${start}`);
});

test('a year the holiday file does not cover, or no file, gives no date', () => {
  assert.match(end('2029-12-28T15:00:00Z', period('sec-8k'), SEC), /does not cover 2030/);
  assert.match(end('2026-12-23T15:00:00Z', period('sec-8k'), { ...SEC, calendar: null }), /need the file of days/);
});

test('the zone and the last hour of the SEC are data with their own source, and without them nothing is computed', () => {
  assert.deepEqual([SEC.timeZone, SEC.dayEndsAt], ['America/New_York', '17:30']);
  assert.match(SEC.zoneSource.url, /^https:\/\/www\.sec\.gov\//);
  assert.match(SEC.zoneSource.checkedOn, /^\d{4}-\d{2}-\d{2}$/);
  for (const change of [{ timeZone: undefined }, { timeZone: 'EST' }, { timeZone: 'America/Nowhere' }, { dayEndsAt: undefined }, { dayEndsAt: '5:30 pm' }, { zoneSource: undefined }]) {
    assert.ok(dataProblems({ ...DATA, regimes: DATA.regimes.map((r) => (r.id === 'sec' ? { ...r, ...change } : r)) }).length, JSON.stringify(change));
  }
  assert.ok(dataProblems({ ...DATA, plausibleDays: undefined }).length);
  const spoiled = DATA.steps.map((s) => (s.afterHandling ? { ...s, afterHandling: { ...s.afterHandling, period: { amount: 1, unit: 'moons' } } } : s));
  assert.match(dataProblems({ ...DATA, steps: spoiled }).join(), /nis2-final-report has a second period nobody can compute/);
});

const INCIDENT = { id: 'inc-1', detectedAt: '2026-12-29T08:00:00Z', awareAt: '2026-12-29T09:00:00Z', state: 'open' };
const row = (step, change = {}) => ({ id: `n-${step}`, step, judgement: 'applies', judgedBy: 'Ada Example', judgedAt: '2026-12-29T10:00:00Z', because: 'x', startedAt: '2026-12-29T09:00:00Z', sentBy: 'Ada Example', ...change });
const judge = (notices, { regimes = ['gdpr'], now = '2027-01-05T12:00:00Z', incident = {}, only = null } = {}) => {
  const data = only ? { ...DATA, steps: DATA.steps.filter((s) => only.includes(s.id)) } : DATA;
  const got = judgeNotices({ incident: { ...INCIDENT, ...incident }, notices, data, regimes, now: instant(now) }, { instant, calendar });
  return { ...got, rules: got.findings.map((f) => f.rule), text: [...got.lines, ...got.findings.map((f) => f.message)].join('\n') };
};
const GDPR = { only: ['gdpr-authority'] };

test('a deadline is printed where the rule counts it, with UTC beside it', () => {
  const sec = judge([row('sec-8k', { startedAt: '2026-12-24T02:00:00Z' })], { regimes: ['sec'], now: '2026-12-29T12:00:00Z', incident: { detectedAt: '2026-12-20T08:00:00Z', awareAt: '2026-12-20T09:00:00Z' } });
  assert.match(sec.text, /due 2026-12-30 17:30 America\/New_York \(2026-12-30T22:30:00Z\)/);
  const local = judge([row('gdpr-authority', { startedAt: '2026-12-29T10:00:00+01:00' })], { ...GDPR, now: '2026-12-30T12:00:00Z' });
  assert.match(local.text, /due 2027-01-01T10:00:00\+01:00 \(2027-01-01T09:00:00Z\)/);
});

test('a notice dated before anybody knew, or a year away, says nothing about being on time', () => {
  // The slip of every January: sent on 3 January 2027 and typed with the old year.
  for (const sentAt of ['2026-01-03T10:00:00Z', '2026-12-29T08:59:59Z', '2028-01-03T10:00:00Z']) {
    const r = judge([row('gdpr-authority', { sentAt })], { ...GDPR, now: '2028-02-01T12:00:00Z' });
    assert.match(r.unmeasured.join(), /one of the two dates is wrong/, sentAt);
    assert.match(r.text, /due 2027-01-01T09:00:00Z/, 'the deadline is still printed');
  }
  for (const change of [{ startedAt: '2025-12-29T09:00:00Z' }, { startedAt: '2028-12-29T09:00:00Z' }, { dueBy: '2026-01-01T09:00:00Z' }]) {
    assert.match(judge([row('gdpr-authority', change)], { ...GDPR, now: '2029-01-01T00:00:00Z' }).unmeasured.join(), /cannot be right/, JSON.stringify(change));
  }
  assert.match(judge([row('gdpr-data-subjects', { sentAt: '2026-01-03T10:00:00Z' })], { only: ['gdpr-data-subjects'] }).unmeasured.join(), /one of the two dates is wrong/);
  assert.match(judge([row('other', { dueBy: '2027-01-02T00:00:00Z', sentAt: '2026-01-01T10:00:00Z' })], { regimes: [] }).unmeasured.join(), /one of the two dates is wrong/);
  assert.deepEqual(judge([row('gdpr-authority', { sentAt: '2026-12-31T09:00:00Z' })], GDPR).unmeasured, []);
});

const NIS2 = { regimes: ['nis2'] };
const early = row('nis2-early-warning', { sentAt: '2026-12-30T08:00:00Z' });
const notification = row('nis2-notification', { sentAt: '2026-12-31T10:00:00Z' });
const progress = (sentAt) => row('nis2-progress-report', { sentAt });
const final = (sentAt) => row('nis2-final-report', { sentAt });
const closed = (closedAt) => ({ state: 'closed', closedAt });

test('an incident still going on after a month owes a progress report, and later the final one', () => {
  const later = { ...NIS2, now: '2027-06-20T12:00:00Z' };
  const open = judge([early, notification, progress('2027-01-20T10:00:00Z'), final()], later);
  assert.match(open.text, /nis2-final-report .*still being handled.*1 month after/);
  assert.deepEqual(open.rules, [], 'the progress report was sent');
  assert.deepEqual(judge([early, notification, final()], later).rules, ['not-judged-by-a-person'], 'nobody judged the progress report');
  assert.deepEqual(judge([early, notification, progress(), final()], later).rules, ['deadline-missed'], 'it was not sent');
  // The handling ends: the month of the final report runs from that day.
  const after = { ...later, incident: closed('2027-06-01T09:00:00Z') };
  const sent = progress('2027-01-20T10:00:00Z');
  assert.match(judge([early, notification, sent, final()], after).text, /nis2-final-report .*due 2027-07-01T09:00:00Z/);
  assert.deepEqual(judge([early, notification, sent, final()], { ...after, now: '2027-07-02T00:00:00Z' }).rules, ['deadline-missed']);
  assert.deepEqual(judge([early, notification, sent, final('2027-06-30T10:00:00Z')], { ...after, now: '2027-07-02T00:00:00Z' }).rules, []);
  // A final report sent while the handling goes on is a contradiction, not a closed duty.
  assert.match(judge([early, notification, sent, final('2027-01-25T10:00:00Z')], later).unmeasured.join(), /nis2-final-report/);
});

test('an incident over within the month owes the final report alone, and nothing closes a duty of another kind', () => {
  const over = { ...NIS2, now: '2027-02-05T12:00:00Z', incident: closed('2027-01-10T09:00:00Z') };
  const good = judge([early, notification, final('2027-01-30T10:00:00Z')], over);
  assert.deepEqual([good.rules, good.unmeasured], [[], []]);
  assert.deepEqual(judge([early, notification, progress('2027-01-20T10:00:00Z'), final()], over).rules, ['deadline-missed'], 'a progress report is not the final one');
  const before = { ...NIS2, now: '2027-01-02T12:00:00Z' };
  assert.deepEqual(judge([early, row('nis2-notification'), final()], before).rules, ['deadline-missed'], 'an early warning is not the notification');
  assert.deepEqual(judge([row('nis2-early-warning'), notification, final()], before).rules, ['deadline-missed'], 'nor the other way round');
  assert.match(judge([early, notification, final()], before).text, /nis2-progress-report .*only if the incident is still being handled on 2027-01-31T10:00:00Z/);
});

test('a dueBy typed one year later is a doubt, up to 300 days are not', () => {
  const other = (dueBy) => judge([row('other', { dueBy, dueBySource: { title: 'Example contract' } })], { regimes: [], now: '2027-02-10T12:00:00Z' });
  assert.deepEqual(other('2027-02-01T20:00:00Z').rules, ['deadline-missed']);
  assert.match(other('2028-02-01T20:00:00Z').unmeasured.join(), /dueBy 2028-02-01T20:00:00Z cannot be right/);
  assert.deepEqual(other('2027-10-25T09:00:00Z').unmeasured, [], '300 days after awareness');
  assert.match(other('2027-10-25T09:00:01Z').unmeasured.join(), /cannot be right/);
});

test('a first sign found long afterwards does not hide the deadline: the limit runs from awareness', () => {
  const incident = { detectedAt: '2025-06-01T08:00:00Z' };
  const r = judge([row('gdpr-authority')], { ...GDPR, now: '2026-12-30T12:00:00Z', incident });
  assert.deepEqual(r.unmeasured, []);
  assert.match(r.text, /due 2027-01-01T09:00:00Z/);
});

test('a notification typed with the wrong year starts no other clock', () => {
  const slip = row('nis2-notification', { sentAt: '2025-12-31T10:00:00Z' });
  const r = judge([early, slip, final()], { ...NIS2, now: '2027-01-02T12:00:00Z' });
  assert.match(r.unmeasured.join(), /one of the two dates is wrong/);
  assert.match(r.text, /nis2-final-report .*starts when nis2-notification is sent/);
});

test('when nobody wrote the moment of awareness, the period is counted from the first sign', () => {
  const r = judge([], { ...GDPR, incident: { awareAt: undefined }, now: '2026-12-30T12:00:00Z' });
  assert.match(r.text, /72 hours from 2026-12-29T08:00:00Z, the first sign, end at the earliest at 2027-01-01T08:00:00Z/);
});

test('a final report nobody judged prints its date once the month is running', () => {
  assert.match(judge([early, notification], { ...NIS2, now: '2027-01-02T12:00:00Z' }).text, /nis2-final-report .*nobody has judged.*1 month from 2026-12-31T10:00:00Z end at 2027-01-31T10:00:00Z/);
});

test('a later moment never replaces the computed one in silence, and an earlier one does', () => {
  const dueBySource = { title: 'Example law' };
  const late = judge([row('gdpr-authority', { dueBy: '2027-03-01T00:00:00Z', dueBySource })], GDPR);
  assert.deepEqual(late.rules.sort(), ['deadline-missed', 'later-than-the-text']);
  assert.match(late.text, /2027-03-01T00:00:00Z.*2027-01-01T09:00:00Z/);
  const soon = judge([row('gdpr-authority', { dueBy: '2026-12-30T09:00:00Z', dueBySource, sentAt: '2026-12-30T10:00:00Z' })], GDPR);
  assert.deepEqual(soon.rules, ['sent-late']);
  assert.match(soon.text, /due 2026-12-30T09:00:00Z \(from Example law; from the text it would be 2027-01-01T09:00:00Z\)/);
});

test('of two judgements on one step the one that applies is counted, and one by nobody is none', () => {
  const no = row('gdpr-authority', { id: 'n-no', judgement: 'does-not-apply' });
  assert.deepEqual(judge([no, row('gdpr-authority')], GDPR).rules, ['deadline-missed']);
  for (const change of [{ judgedBy: undefined }, { because: undefined }]) {
    const r = judge([{ ...no, ...change }], GDPR);
    assert.deepEqual(r.rules, ['not-judged-by-a-person']);
    assert.doesNotMatch(r.text, /undefined/);
  }
});

test('DORA: the initial notification has two limits, and each later report counts from the one before it', () => {
  const rows = [
    row('dora-initial', { startedAt: '2026-12-29T11:00:00Z', sentAt: '2026-12-29T14:00:00Z' }), row('dora-initial-latest', { sentAt: '2026-12-29T14:00:00Z' }),
    row('dora-intermediate', { sentAt: '2026-12-31T10:00:00Z' }), row('dora-final'),
  ];
  const r = judge(rows, { regimes: ['dora'], now: '2027-01-02T12:00:00Z' });
  assert.deepEqual(r.rules, [], r.text);
  for (const due of ['dora-initial .*due 2026-12-29T15:00:00Z', 'dora-initial-latest .*due 2026-12-30T09:00:00Z', 'dora-intermediate .*due 2027-01-01T14:00:00Z', 'dora-final .*due 2027-01-31T10:00:00Z']) assert.match(r.text, new RegExp(due));
});

test('Cyber Resilience Act: hours, days and a month, each from its own moment', () => {
  const r = judge([row('cra-vulnerability-warning'), row('cra-vulnerability-final', { startedAt: '2026-12-30T10:00:00Z' }), row('cra-incident-notification', { sentAt: '2026-12-31T10:00:00Z' }), row('cra-incident-final')], { regimes: ['cra'], now: '2026-12-31T12:00:00Z' });
  for (const due of ['cra-vulnerability-warning .*due 2026-12-30T09:00:00Z', 'cra-vulnerability-final .*due 2027-01-13T10:00:00Z .*14 days', 'cra-incident-final .*due 2027-01-31T10:00:00Z']) assert.match(r.text, new RegExp(due));
  assert.ok(r.rules.includes('deadline-missed'), 'the early warning was due the day before');
});

test('every rule and step has its source, its day and its words, and the register offers exactly these steps', () => {
  assert.deepEqual(dataProblems(DATA), []);
  for (const id of ['dora', 'cra']) {
    assert.ok(dataProblems({ ...DATA, regimes: DATA.regimes.map((r) => (r.id === id ? { ...r, source: { ...r.source, checkedOn: undefined } } : r)) }).length, `${id} without a day`);
    assert.ok(dataProblems({ ...DATA, regimes: DATA.regimes.map((r) => (r.id === id ? { ...r, source: undefined } : r)) }).length, `${id} without a source`);
  }
  const register = JSON.parse(fs.readFileSync(new URL('../registers/incident-notices.json', import.meta.url), 'utf8'));
  assert.deepEqual(register.fields.step.values, [...DATA.steps.map((s) => s.id), 'other']);
});
