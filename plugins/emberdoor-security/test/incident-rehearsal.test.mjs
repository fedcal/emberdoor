/**
 * A rehearsal: one invented incident from the first sign to the last report, written down step by step as a team would,
 * with the answer the check gives at each moment. Nothing here happened: names, machines and files are made up.
 *
 * Anybody can repeat it, and read what the check says at each step:
 *   REHEARSAL=show node --test plugins/emberdoor-security/test/incident-rehearsal.test.mjs
 *
 * The story: a small company that owes notices under GDPR and NIS2 finds a stranger inside its order server.
 */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

import { run } from '../scripts/check-incident.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rehearsal-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const put = (rel, body) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), typeof body === 'string' ? body : JSON.stringify(body, null, 2));
};

const CHAT = 'https://example.com/chat/order-server';
const MEMORY = 'security/incidents/inc-7/memory.txt';
const SAVED = 'an invented list of running programs';
/** The record as it stands: each step adds rows to it or corrects one, and the check reads the files. */
const record = { incidents: [], 'incident-timeline': [], 'incident-evidence': [], 'evidence-handling': [], 'incident-notices': [] };

const add = (register, ...rows) => { record[register] = [...record[register], ...rows]; };
const correct = (register, id, change) => { record[register] = record[register].map((r) => (r.id === id ? { ...r, ...change } : r)); };
const wrote = (id, at, kind, fact, more = {}) => add('incident-timeline', { id, incident: 'inc-7', at, kind, fact, source: CHAT, basis: 'written-live', recordedBy: 'Alan Example', ...more });
const quiet = (id, at, until, because) => wrote(id, at, 'nothing-recorded', 'Nobody worked on it.', { until, because });
const judged = (step, judgement, because, startedAt) => add('incident-notices', { id: `n-${step}`, incident: 'inc-7', step, judgement, judgedBy: 'Ada Example', judgedAt: '2026-12-29T10:00:00Z', because, ...(startedAt ? { startedAt } : {}) });
const sent = (step, sentAt) => correct('incident-notices', `n-${step}`, { sentAt, sentBy: 'Ada Example', receipt: `https://example.com/receipts/${step}` });

async function at(moment, code, rules, says = []) {
  put('.emberdoor/config.json', { security: { incidents: { maxTimelineGapMinutes: 90, regimes: ['gdpr', 'nis2'] } } });
  for (const [id, rows] of Object.entries(record)) put(`.emberdoor/registers/${id}.json`, { register: id, rows, ...(rows.length ? {} : { emptyBecause: 'nothing yet' }) });
  const answers = [];
  for (const more of [[], ['--json']]) assert.equal(await run(['--root', root, ...more], { now: new Date(moment), out: (s) => answers.push(s) }), code, answers.at(-1));
  const report = JSON.parse(answers[1]);
  const found = [...report.incidents.flatMap((i) => i.findings), ...report.rowFindings].map((f) => f.rule);
  if (process.env.REHEARSAL === 'show') console.log(`\n=== ${moment}, exit ${code}\n${answers[0]}`);
  assert.deepEqual([...new Set(found)].sort(), [...rules].sort(), answers[0]);
  for (const words of says) assert.match(answers[0], words);
}

test('one invented incident, from the first sign to the last report', async (t) => {
  const step = (name, fn) => t.test(name, fn);

  await step('20 minutes in: only the first sign is written, and the answer is 2 with every deadline', async () => {
    add('incidents', {
      id: 'inc-7', title: 'A stranger inside the order server', severity: 'sev1', detectedAt: '2026-12-29T09:00:00Z', awareEvidence: CHAT, compromiseSuspected: 'yes',
      lead: 'Ada Example', operations: 'Grace Example', communications: 'Ada Example', scribe: 'Alan Example', state: 'open',
    });
    wrote('t-1', '2026-12-29T09:00:00Z', 'observed', 'The order server sends data to an address nobody knows.');
    await at('2026-12-29T09:20:00Z', 2, ['missing-field', 'not-judged-by-a-person'], [/the moment somebody knew is missing/, /24 hours from 2026-12-29T09:00:00Z, the first sign, end at the earliest at 2026-12-30T09:00:00Z/]);
  });

  await step('half an hour in: somebody writes who knew when, and nobody has judged the notices yet', async () => {
    correct('incidents', 'inc-7', { awareAt: '2026-12-29T09:15:00Z' });
    await at('2026-12-29T09:30:00Z', 1, ['not-judged-by-a-person'], [/72 hours from 2026-12-29T09:15:00Z end at 2027-01-01T09:15:00Z/]);
  });

  await step('one hour in: a person has judged each notice, and the clocks run', async () => {
    judged('gdpr-authority', 'applies', 'The server holds the addresses of the customers.', '2026-12-29T09:15:00Z');
    judged('gdpr-data-subjects', 'does-not-apply', 'What was copied is encrypted and the key is elsewhere.');
    judged('gdpr-controller', 'does-not-apply', 'The data are ours: we process them for nobody.');
    for (const id of ['nis2-early-warning', 'nis2-notification']) judged(id, 'applies', 'The order service stopped for all customers.', '2026-12-29T09:15:00Z');
    for (const id of ['nis2-progress-report', 'nis2-final-report']) judged(id, 'applies', 'They follow the notification.');
    await at('2026-12-29T10:05:00Z', 0, [], [/nis2-early-warning .*due 2026-12-30T09:15:00Z/, /nis2-final-report .*starts when nis2-notification is sent/]);
  });

  await step('somebody erases the server before saving its memory', async () => {
    wrote('t-2', '2026-12-29T10:10:00Z', 'action', 'The order server is installed again from zero.', { asset: 'order server', destroysEvidence: true });
    await at('2026-12-29T10:20:00Z', 1, ['erased-before-saved']);
  });

  await step('the record is corrected: the memory had been saved, and who decided is written', async () => {
    put(MEMORY, SAVED);
    correct('incident-timeline', 't-2', { decidedBy: 'Ada Example', because: 'The memory was already saved and the stranger was still inside.' });
    add('incident-evidence', {
      id: 'ev-1', incident: 'inc-7', what: 'What was running on the order server', asset: 'order server', layer: 'memory-and-processes', collectedAt: '2026-12-29T09:50:00Z', collectedBy: 'Grace Example',
      collectedWith: 'the console of the provider', storedAt: 'encrypted disk EX-1', sha256: crypto.createHash('sha256').update(SAVED).digest('hex'), file: MEMORY,
    });
    await at('2026-12-29T10:30:00Z', 1, ['item-nobody-handled'], [/ev-1/]);
    add('evidence-handling', { id: 'h-1', evidence: 'ev-1', at: '2026-12-29T09:55:00Z', by: 'Grace Example', action: 'stored', why: 'the first copy' });
    await at('2026-12-29T10:30:00Z', 0, []);
  });

  await step('the next morning: a silent night and a missed early warning', async () => {
    await at('2026-12-30T09:30:00Z', 1, ['deadline-missed', 'gap-in-timeline']);
    quiet('t-3', '2026-12-29T10:30:00Z', '2026-12-30T09:00:00Z', 'The server was apart from the network and the team slept in turns.');
    sent('nis2-early-warning', '2026-12-30T08:50:00Z');
    await at('2026-12-30T09:30:00Z', 0, [], [/nis2-early-warning .*sent 2026-12-30T08:50:00Z by Ada Example/]);
  });

  await step('the notification goes out, and the old year is typed by habit in the other one', async () => {
    quiet('t-4', '2026-12-30T09:30:00Z', '2027-01-04T09:00:00Z', 'The team watched the new server; nothing moved.');
    sent('nis2-notification', '2026-12-31T16:00:00Z');
    sent('gdpr-authority', '2026-01-01T08:00:00Z');
    await at('2027-01-04T09:30:00Z', 2, ['deadline-missed'], [/recorded as sent 2026-01-01T08:00:00Z, and it counts from 2026-12-29T09:15:00Z: one of the two dates is wrong/]);
    sent('gdpr-authority', '2027-01-01T08:00:00Z');
    await at('2027-01-04T09:30:00Z', 0, [], [/nis2-final-report .*due 2027-01-31T16:00:00Z/]);
  });

  await step('a month later it still goes on: the progress report is owed, and does not stand for the final one', async () => {
    quiet('t-5', '2027-01-04T09:30:00Z', '2027-02-02T09:00:00Z', 'The provider was looking for the way in; its reports are in the chat.');
    await at('2027-02-02T09:30:00Z', 1, ['deadline-missed'], [/nis2-progress-report .*due 2027-01-31T16:00:00Z/]);
    sent('nis2-progress-report', '2027-01-29T11:00:00Z');
    await at('2027-02-02T09:30:00Z', 0, [], [/nis2-final-report .*still being handled/]);
  });

  await step('it is over when a person says so, and the month of the final report begins', async () => {
    correct('incidents', 'inc-7', { state: 'closed', closedAt: '2027-02-02T10:00:00Z' });
    await at('2027-02-02T11:00:00Z', 1, ['closed-by-nobody']);
    correct('incidents', 'inc-7', { closedBy: 'Ada Example', review: 'https://example.com/reviews/inc-7' });
    await at('2027-02-02T11:00:00Z', 0, [], [/nis2-final-report .*due 2027-03-02T10:00:00Z/]);
    await at('2027-03-03T09:00:00Z', 1, ['deadline-missed'], [/nis2-final-report/]);
    sent('nis2-final-report', '2027-03-01T15:00:00Z');
    await at('2027-03-03T09:00:00Z', 0, [], [/Nothing to look at in what was recorded/, /Not legal advice/]);
  });

  await step('months later somebody changes the saved file', async () => {
    put(MEMORY, `${SAVED}, tidied`);
    await at('2027-06-01T09:00:00Z', 1, ['evidence-changed']);
  });
});
