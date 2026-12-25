/** The incident record (ROADMAP M39). Every incident, name and log below is invented. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { dataProblems } from '../lib/deadlines.mjs';
import { run } from '../scripts/check-incident.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = (rel) => JSON.parse(fs.readFileSync(path.join(PLUGIN, rel), 'utf8'));
const first = (id, change) => JSON.parse(JSON.stringify({ ...json(`registers/${id}.json`).example[0], ...change }));
const DATA = json('data/notification-deadlines.json');
const LOG = 'a saved sign-in log';
const HASH = crypto.createHash('sha256').update(LOG).digest('hex');
const FILE = 'security/incidents/inc-1/signin.log';
const NOW = new Date('2026-12-23T10:00:00Z');
const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

const incident = (change = {}) => first('incidents', change);
const event = (id, at, change = {}) => first('incident-timeline', { id, at, source: 'https://example.com/chat', ...change });
const item = (change = {}) => first('incident-evidence', { sha256: HASH, ...change });
const hand = (change = {}) => first('evidence-handling', change);
const notice = (step, change = {}) => first('incident-notices', { id: `n-${step}`, step, judgedAt: '2026-12-23T09:30:00Z', ...change });
const TIMELINE = [event('t-1', '2026-12-23T08:00:00Z'), event('t-2', '2026-12-23T08:45:00Z'), event('t-3', '2026-12-23T09:40:00Z')];
const NOTICES = [
  notice('gdpr-authority'), notice('gdpr-data-subjects', { judgement: 'does-not-apply', because: 'no high risk' }), notice('gdpr-controller', { judgement: 'does-not-apply', because: 'we are the controller' }),
];
const LIMITS = { maxTimelineGapMinutes: 60, regimes: ['gdpr'] };

function project({ incidents = [incident()], timeline = TIMELINE, evidence = [item()], handling = [hand()], notices = NOTICES, limits = LIMITS, files = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'inc-'));
  made.push(root);
  const rows = { incidents, 'incident-timeline': timeline, 'incident-evidence': evidence, 'evidence-handling': handling, 'incident-notices': notices };
  const all = { [FILE]: LOG, '.emberdoor/config.json': { security: limits ? { incidents: limits } : {} }, ...files };
  for (const [id, list] of Object.entries(rows)) if (list) all[`.emberdoor/registers/${id}.json`] = { register: id, rows: list, ...(list.length ? {} : { emptyBecause: 'none yet' }) };
  for (const [rel, body] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return root;
}
async function check(setup, { now = NOW, args = [], ...more } = {}) {
  let text = '';
  const code = await run(['--root', project(setup), '--json', ...args], { now, out: (s) => { text += s; }, ...more });
  const report = text.startsWith('{') ? JSON.parse(text) : { incidents: [], rowFindings: [], unmeasured: [text] };
  const findings = [...report.incidents.flatMap((i) => i.findings), ...report.rowFindings];
  return { code, report, text, findings, rules: [...new Set(findings.map((f) => f.rule))].sort(), deadlines: report.incidents.flatMap((i) => i.deadlines).join('\n'), notes: report.incidents.flatMap((i) => i.notes).join('\n') };
}
async function finds(rule, setup, opts) {
  const r = await check(setup, opts);
  assert.equal(r.code, 1, r.text);
  assert.deepEqual(r.rules, [rule], r.text);
  return r;
}

test('a whole record with a judged deadline ahead is clean, and says how long is left', async () => {
  const r = await check();
  assert.equal(r.code, 0, r.text);
  assert.match(r.deadlines, /gdpr-authority .*due 2026-12-26T08:40:00Z \(72 hours from 2026-12-23T08:40:00Z, Article 33\(1\)\), 2 days left/);
});

test('a missing register, or a limit nobody chose, is 2, and the deadlines are still printed', async () => {
  for (const key of ['incidents', 'timeline', 'evidence', 'handling', 'notices']) assert.equal((await check({ [key]: null })).code, 2, key);
  const unset = await check({ limits: null, notices: [] });
  assert.equal(unset.code, 2);
  assert.match(unset.report.unmeasured.join(), /how many minutes|For how many minutes/);
  assert.match(unset.report.unmeasured.join(), /Which notification rules could concern you/);
  assert.match(unset.findings.map((f) => f.message).join('\n'), /nis2-early-warning.*24 hours from 2026-12-23T08:40:00Z end at 2026-12-24T08:40:00Z/);
  for (const regimes of [[], ['gdrp'], ['none', 'gdpr'], 'gdpr']) assert.equal((await check({ limits: { ...LIMITS, regimes } })).code, 2, JSON.stringify(regimes));
  assert.equal((await check({ incidents: [] })).code, 2, 'no incident');
  assert.equal((await check({}, { args: ['--incident', 'inc-9'] })).code, 2, 'no such incident');
});

test('a hole in the timeline is found at the start, in the middle and up to now', async () => {
  const start = await finds('gap-in-timeline', { timeline: TIMELINE.slice(2) });
  assert.match(start.findings[0].message, /100 minutes with nothing recorded between the first sign/);
  const middle = await finds('gap-in-timeline', { timeline: [TIMELINE[0], TIMELINE[2]] });
  assert.match(middle.findings[0].message, /between t-1 .* and t-3/);
  const end = await finds('gap-in-timeline', {}, { now: new Date('2026-12-23T11:00:00Z') });
  assert.match(end.findings[0].message, /between t-3 .* and now/);
  assert.equal((await check({ timeline: [...TIMELINE].reverse() })).code, 0, 'the order of the rows does not matter');
});

test('a stretch with nothing to record is written with its reason, and is counted aloud', async () => {
  const night = event('t-4', '2026-12-23T10:00:00Z', { kind: 'nothing-recorded', fact: 'everybody slept, the account is locked', until: '2026-12-23T18:00:00Z' });
  const r = await check({ timeline: [...TIMELINE, night] }, { now: new Date('2026-12-23T18:30:00Z') });
  assert.equal(r.code, 0, r.text);
  assert.match(r.notes, /8\.0 hours are covered by entries that say nothing was recorded/);
  await finds('silence-without-end', { timeline: [...TIMELINE, { ...night, until: undefined }] });
});

test('a closed incident is measured up to its closing, and an entry after it fills nothing', async () => {
  const closed = incident({ state: 'closed', closedAt: '2026-12-23T12:00:00Z', closedBy: 'Ada Example' });
  const late = event('t-9', '2026-12-23T12:30:00Z');
  const r = await finds('gap-in-timeline', { incidents: [closed], timeline: [...TIMELINE, late], notices: [notice('gdpr-authority', { sentAt: '2026-12-23T09:50:00Z', sentBy: 'Ada Example', receipt: 'https://example.com/r' }), ...NOTICES.slice(1)] }, { now: new Date('2026-12-28T10:00:00Z') });
  assert.match(r.findings[0].message, /the closing/);
  await finds('closed-by-nobody', { incidents: [{ ...closed, closedBy: undefined, closedAt: '2026-12-23T10:00:00Z' }], notices: NOTICES.slice(0) });
});

test('a decision has a name and a reason, and an agent is not a name', async () => {
  const decision = { kind: 'decision', decidedBy: 'Ada Example', because: 'the account is in use' };
  assert.equal((await check({ timeline: [TIMELINE[0], event('t-2', '2026-12-23T08:45:00Z', decision), TIMELINE[2]] })).code, 0);
  for (const field of ['decidedBy', 'because']) await finds('decision-by-nobody', { timeline: [TIMELINE[0], event('t-2', '2026-12-23T08:45:00Z', { ...decision, [field]: undefined }), TIMELINE[2]] });
  await finds('not-a-person', { timeline: [TIMELINE[0], event('t-2', '2026-12-23T08:45:00Z', { ...decision, decidedBy: 'Claude' }), TIMELINE[2]] });
  await finds('missing-field', { incidents: [incident({ lead: undefined })] });
});

test('an entry with no source is a finding, and so is a time that has not come', async () => {
  assert.ok((await check({ timeline: [TIMELINE[0], { ...TIMELINE[1], source: undefined }, TIMELINE[2]] })).rules.includes('missing-field'));
  await finds('in-the-future', { notices: [notice('gdpr-authority', { sentAt: '2026-12-23T23:00:00Z', sentBy: 'Ada Example', receipt: 'https://example.com/r' }), ...NOTICES.slice(1)] });
});

test('evidence needs a fingerprint, a file that still has it, and a hand', async () => {
  await finds('evidence-without-hash', { evidence: [item({ sha256: undefined })] });
  await finds('evidence-changed', { files: { [FILE]: 'edited' } });
  await finds('evidence-not-readable', { evidence: [item({ file: 'security/incidents' })] });
  await finds('file-missing', { evidence: [item({ file: 'gone.log' })] });
  assert.equal((await check({ evidence: [item({ file: undefined })] })).code, 0, 'kept outside the project');
  assert.ok((await check({ evidence: [item(), item({ id: 'ev-2' })] })).rules.includes('item-nobody-handled'));
});

test('the chain of hands has no hole', async () => {
  const at = (minute) => `2026-12-23T09:${minute}:00Z`;
  const over = hand({ id: 'h-2', at: at('10'), action: 'handed-over', to: 'Alan Example' });
  const look = hand({ id: 'h-3', at: at('20'), by: 'Alan Example', action: 'examined' });
  assert.equal((await check({ handling: [hand(), over, look] })).code, 0);
  await finds('custody-broken', { handling: [hand(), look] });
  await finds('custody-broken', { handling: [hand(), over, { ...look, by: 'Grace Example' }] });
  await finds('custody-broken', { handling: [hand({ action: 'examined' })] });
  await finds('custody-broken', { handling: [hand(), hand({ id: 'h-2', at: at('10'), action: 'destroyed' }), hand({ id: 'h-3', at: at('20'), action: 'examined' })] });
  await finds('handled-before-collected', { handling: [hand({ at: '2026-12-23T08:10:00Z' })] });
  await finds('handed-to-nobody', { handling: [hand(), { ...over, to: undefined }] });
});

test('something erased before its memory was saved is found, unless a person decided it with a reason', async () => {
  const wipe = (change = {}) => event('t-3', '2026-12-23T09:40:00Z', { kind: 'action', asset: 'Admin portal', destroysEvidence: true, ...change });
  const setup = (change, more = {}) => ({ timeline: [...TIMELINE.slice(0, 2), wipe(change)], ...more });
  await finds('erased-before-saved', setup());
  const memory = item({ id: 'ev-2', layer: 'memory-and-processes', collectedAt: '2026-12-23T09:00:00Z', file: undefined });
  const both = { evidence: [item(), memory], handling: [hand(), hand({ id: 'h-2', evidence: 'ev-2', at: '2026-12-23T09:01:00Z' })] };
  assert.equal((await check(setup({}, both))).code, 0);
  const tooLate = { evidence: [item(), { ...memory, collectedAt: '2026-12-23T09:50:00Z' }], handling: [hand(), hand({ id: 'h-2', evidence: 'ev-2', at: '2026-12-23T09:51:00Z' })] };
  await finds('erased-before-saved', setup({}, tooLate));
  await finds('erased-before-saved', setup({ asset: 'another server' }, both));
  const decided = await check(setup({ decidedBy: 'Ada Example', because: 'patients were waiting' }));
  assert.equal(decided.code, 0);
  assert.match(decided.notes, /as Ada Example decided: patients were waiting/);
  assert.equal((await check(setup({ destroysEvidence: false }))).code, 0);
  assert.equal((await check(setup({}, { incidents: [incident({ compromiseSuspected: 'no' })] }))).code, 0);
  await finds('action-incomplete', setup({ destroysEvidence: undefined }));
});

test('a notification nobody judged is a finding that prints its period', async () => {
  for (const notices of [NOTICES.slice(1), [notice('gdpr-authority', { judgement: 'not-judged', judgedBy: undefined }), ...NOTICES.slice(1)]]) {
    const r = await finds('not-judged-by-a-person', { notices });
    assert.match(r.findings[0].message, /If it applies, 72 hours from 2026-12-23T08:40:00Z end at 2026-12-26T08:40:00Z, 2 days left/);
  }
  await finds('judged-by-nobody', { notices: [notice('gdpr-authority', { because: undefined }), ...NOTICES.slice(1)] });
  await finds('judged-twice', { notices: [...NOTICES, notice('gdpr-authority', { id: 'n-again' })] });
  assert.equal((await check({ notices: [], limits: { ...LIMITS, regimes: ['none'] } })).code, 0);
});

test('a row nobody can read does not hide a deadline', async () => {
  const r = await check({ notices: [notice('gdpr-authority', { startedAt: 'yesterday' }), ...NOTICES.slice(1)], incidents: [incident({ scribe: undefined })] });
  assert.equal(r.code, 1);
  assert.match(r.findings.map((f) => f.message).join('\n'), /72 hours from 2026-12-23T08:40:00Z/);
  assert.equal((await check({ incidents: [incident({ detectedAt: 'yesterday' })] })).code, 2, 'nothing to count from');
});

test('in the first hour, when nobody wrote who knew when, the answer is 2 and the deadlines are printed', async () => {
  for (const awareAt of [undefined, 'yesterday']) {
    const r = await check({ incidents: [incident({ awareAt })], notices: [] });
    assert.equal(r.code, 2);
    assert.match(r.report.unmeasured.join(), /inc-1: the moment somebody knew is missing/);
    assert.match(r.findings.map((f) => f.message).join('\n'), /72 hours from 2026-12-23T08:00:00Z, the first sign, end at the earliest at 2026-12-26T08:00:00Z/);
  }
});

test('a notice typed with the wrong year is 2, never on time', async () => {
  const slip = { sentAt: '2025-12-25T10:00:00Z', sentBy: 'Ada Example', receipt: 'https://example.com/r' };
  const r = await check({ notices: [notice('gdpr-authority', slip), ...NOTICES.slice(1)] });
  assert.equal(r.code, 2, r.text);
  assert.match(r.report.unmeasured.join(), /one of the two dates is wrong/);
});

test('a deadline is missed one second after its end', async () => {
  const setup = { limits: { ...LIMITS, maxTimelineGapMinutes: 100_000 } };
  assert.equal((await check(setup, { now: new Date('2026-12-26T08:40:00Z') })).code, 0);
  const r = await finds('deadline-missed', setup, { now: new Date('2026-12-26T08:40:01Z') });
  assert.match(r.findings[0].message, /nothing shows it was sent/);
});

test('sent in time, sent late, and sent late with the reason the recipient was given', async () => {
  const setup = (change) => ({ limits: { ...LIMITS, maxTimelineGapMinutes: 100_000 }, notices: [notice('gdpr-authority', { sentBy: 'Ada Example', receipt: 'https://example.com/r', ...change }), ...NOTICES.slice(1)] });
  const now = new Date('2027-01-05T10:00:00Z');
  assert.equal((await check(setup({ sentAt: '2026-12-25T10:00:00Z' }), { now })).code, 0);
  await finds('sent-late', setup({ sentAt: '2026-12-27T10:00:00Z' }), { now });
  const explained = await check(setup({ sentAt: '2026-12-27T10:00:00Z', delayReason: 'the office was closed' }), { now });
  assert.equal(explained.code, 0);
  assert.match(explained.deadlines, /SENT LATE/);
  await finds('sent-without-receipt', setup({ sentAt: '2026-12-25T10:00:00Z', receipt: undefined }), { now });
  await finds('clock-without-start', setup({ startedAt: undefined, sentBy: undefined, receipt: undefined }));
});

test('GDPR and NIS2 run side by side, each with its own periods and units', async () => {
  const sent = { sentAt: '2026-12-23T09:50:00Z', sentBy: 'Ada Example', receipt: 'https://example.com/r' };
  const nis2 = [notice('nis2-early-warning'), notice('nis2-notification', sent), notice('nis2-final-report', { startedAt: undefined })];
  const both = { ...LIMITS, regimes: ['gdpr', 'nis2'] };
  const r = await check({ limits: both, notices: [...NOTICES, ...nis2] });
  assert.equal(r.code, 0, r.text);
  assert.match(r.deadlines, /gdpr-authority .*due 2026-12-26T08:40:00Z \(72 hours/);
  assert.match(r.deadlines, /nis2-early-warning .*due 2026-12-24T08:40:00Z \(24 hours/);
  assert.match(r.deadlines, /nis2-final-report .*due 2027-01-23T09:50:00Z \(1 month from 2026-12-23T09:50:00Z/);
  const waiting = await check({ limits: both, notices: [...NOTICES, nis2[0], notice('nis2-notification'), nis2[2]] });
  assert.match(waiting.deadlines, /nis2-notification .*due 2026-12-26T08:40:00Z \(72 hours/);
  assert.match(waiting.deadlines, /starts when nis2-notification is sent, then 1 month/);
});

test('business days need the days the office is closed: without them the answer is 2', async () => {
  const sec = (more = {}) => ({ notices: [notice('sec-8k', { startedAt: '2026-12-23T09:00:00-05:00', judgedAt: '2026-12-23T14:00:00Z' })], limits: { ...LIMITS, regimes: ['sec'], maxTimelineGapMinutes: 1000, ...more } });
  const now = new Date('2026-12-23T15:00:00Z');
  const without = await check(sec(), { now });
  assert.equal(without.code, 2, without.text);
  assert.match(without.report.unmeasured.join(), /business days need the file of days/);
  const days = { files: { 'closed.txt': '# covers: 2026-2027\n2026-12-25 closed\n2027-01-01 closed\n' } };
  const withDays = await check({ ...sec({ businessHolidays: 'closed.txt' }), files: days.files }, { now });
  assert.equal(withDays.code, 0, withDays.text);
  assert.match(withDays.deadlines, /due 2026-12-30 17:30 America\/New_York \(2026-12-30T22:30:00Z\) \(4 business days/); // 24, 28, 29, 30 December
  for (const body of ['2026-12-25 closed\n', '# covers: 2026\n25/12\n']) assert.equal((await check({ ...sec({ businessHolidays: 'closed.txt' }), files: { 'closed.txt': body } }, { now })).code, 2, body);
  assert.equal((await check(sec({ businessHolidays: 'none.txt' }), { now })).code, 2);
});

test('a moment set by national law or a contract replaces the computed one, with its source', async () => {
  const source = { title: 'Example law', url: 'https://example.com/law', checkedOn: '2026-12-23' };
  const early = { dueBy: '2026-12-23T09:59:00Z', dueBySource: source };
  await finds('deadline-missed', { notices: [notice('gdpr-authority', early), ...NOTICES.slice(1)] });
  await finds('other-moment-without-source', { notices: [notice('gdpr-authority', { dueBy: '2026-12-25T09:59:00Z' }), ...NOTICES.slice(1)] });
  await finds('deadline-missed', { notices: [...NOTICES, notice('other', { notes: 'the insurer', ...early })] });
  await finds('other-without-moment', { notices: [...NOTICES, notice('other')] });
});

test('"without undue delay" has no number: it is shown while open and a finding once closed unsent', async () => {
  const notices = [notice('gdpr-authority', { sentAt: '2026-12-23T09:50:00Z', sentBy: 'Ada Example', receipt: 'https://example.com/r' }), notice('gdpr-data-subjects'), NOTICES[2]];
  assert.match((await check({ notices })).deadlines, /gdpr-data-subjects .*the text gives no number/);
  await finds('never-sent', { notices, incidents: [incident({ state: 'closed', closedAt: '2026-12-23T09:55:00Z', closedBy: 'Ada Example' })] });
});

test('a period never comes from the code', () => {
  for (const f of ['lib/deadlines.mjs', 'scripts/check-incident.mjs']) {
    const code = fs.readFileSync(path.join(PLUGIN, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\b(24|72|30)\s*\*|\b\d+ ?(h|hours|days)\b/, f);
  }
});

test('the periods are data with a source, a day and the words they come from, and the register knows each step', async () => {
  assert.deepEqual(dataProblems(DATA), []);
  assert.deepEqual([...DATA.steps.map((s) => s.id), 'other'], json('registers/incident-notices.json').fields.step.values);
  const broken = [(d) => delete d.regimes[0].source.checkedOn, (d) => delete d.regimes[1].source, (d) => delete d.steps[0].quoted, (d) => { d.steps[0].period.unit = 'moons'; }, (d) => { d.steps[0].clock = 'sent:nothing'; }];
  for (const [i, spoil] of broken.entries()) {
    const d = structuredClone(DATA);
    spoil(d);
    const file = path.join(project(), `data-${i}.json`);
    fs.writeFileSync(file, JSON.stringify(d));
    assert.equal((await check({}, { dataFile: file })).code, 2, `data ${i}`);
  }
  assert.match((await check({ limits: { ...LIMITS, maxTimelineGapMinutes: 1e9 }, notices: [notice('gdpr-authority', { sentAt: '2026-12-23T09:50:00Z', sentBy: 'Ada Example', receipt: 'https://example.com/r' }), ...NOTICES.slice(1)] }, { now: new Date('2028-01-01T00:00:00Z') })).report.notes.join(), /were to be read again/);
});

test('the program answers with its exit code and says what it does not say', () => {
  const spawn = (args) => spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'check-incident.mjs'), ...args], { encoding: 'utf8' });
  const none = spawn(['--root', fs.mkdtempSync(path.join(os.tmpdir(), 'inc-none-'))]);
  assert.equal(none.status, 2);
  assert.match(none.stdout, /this is not a clean record/);
  assert.equal(spawn(['--now', '2026-01-01']).status, 2);
  const old = spawn(['--root', project()]);
  assert.match(old.stdout, /It does not say the incident is understood or over/);
  assert.match(old.stdout, /Notice: /);
  assert.match(old.stdout, /publications\.europa\.eu\/resource\/celex\/32016R0679, read 2026-12-24/);
});
