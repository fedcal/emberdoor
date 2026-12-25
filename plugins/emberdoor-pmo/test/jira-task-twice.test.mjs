// Nothing may be written twice. Each case is a sequence in which an earlier attempt had no clear answer. The program may say
// `not-sent` only when it can prove that nothing left or that nothing arrived; everything else is `unknown`, and is not sent.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ID, MAKE, MOVE, NOW, SAY, SITE, TAKE, ago, applied, arrivesLater, base, doc, drop, reply, withJira,
} from './jira-stand-in.mjs';

const MINUTE = 60_000;
const COMMENT = 'POST /issue/PRE-70/comment';
const look = (input, sentAt) => ({ ...input, do: 'look', sentAt });
const said = (r) => [r.call.outcome, r.detail];

/** Neither a look nor a repeated write takes it for something that did not happen, and nothing is sent. */
async function staysUnknown({ run, writes }, input, sentAt, detail) {
  const sent = writes();
  assert.deepEqual(said(await run(look(input, sentAt))), ['unknown', detail]);
  assert.deepEqual(said(await run({ ...input, sentAt })), ['unknown', detail]);
  assert.equal(writes(), sent, 'nothing was sent');
}

test('B1: a second attempt is protected like the first: its request may still arrive', withJira({}, async (s) => {
  const { jira, run } = s;
  const MOVING = 'POST /issue/PRE-70/transitions';
  jira.faults = { [MOVING]: drop };
  assert.equal((await run(MOVE)).call.outcome, 'unknown');
  jira.now = NOW + 6 * MINUTE;
  jira.faults = { [MOVING]: arrivesLater(jira) };
  const first = ago(0).first;
  assert.equal((await run({ ...MOVE, sentAt: { first, last: first } })).call.outcome, 'unknown');
  jira.faults = {};
  const both = { first, last: ago(-6).last };
  await staysUnknown(s, MOVE, both, 'too-early');
  jira.late();
  jira.now = NOW + 20 * MINUTE;
  assert.equal((await run({ ...MOVE, sentAt: both })).call.outcome, 'done');
  assert.equal(jira.changes.length, 1);
}));

test('B1: a comment of the first attempt that was edited since is still found', withJira({}, async (s) => {
  const { jira, run } = s;
  jira.faults = { [COMMENT]: applied(drop) };
  await run(SAY);
  jira.comments[0].body = doc('Edited by a person');
  jira.now = NOW + 60 * MINUTE;
  await staysUnknown(s, SAY, { first: ago(0).first, last: ago(-30).last }, 'read-back-differs');
}));

test('B2: a new task repeated as if it were the first time is found, however long ago it was made', withJira({}, async ({ jira, run }) => {
  jira.faults = { 'POST /issue': applied(drop) };
  await run(MAKE);
  jira.faults = {};
  for (const minutes of [4, 6, 600]) {
    jira.now = NOW + minutes * MINUTE;
    assert.deepEqual(await run(MAKE).then((r) => [r.call.outcome, r.made]), ['done', 'PRE-71'], `${minutes} minutes later`);
  }
  assert.equal(jira.made.length, 1);
}));

test('a new task that is found with another text or in another project is not "done"', withJira({}, async ({ jira, run }) => {
  jira.faults = { 'POST /issue': applied(drop) };
  await run(MAKE);
  jira.faults = {};
  const made = jira.made[0];
  for (const other of [{ ...made, fields: { ...made.fields, description: doc('Another text') } }, { ...made, key: 'OTHER-1' }]) {
    jira.made = [other];
    assert.deepEqual(said(await run(look(MAKE, ago(10)))), ['unknown', 'read-back-differs']);
  }
}));

test('S1: a run that has waited too long sends nothing', withJira({}, async ({ jira, run, writes }) => {
  for (const input of [MOVE, TAKE, SAY, MAKE]) {
    assert.deepEqual(said(await run(input, { age: () => 91_000 })), ['not-sent', 'too-late'], input.change.kind);
  }
  // The computer slept, or the key store waited for the person, between the reading and the write.
  jira.faults = { 'GET /issue/PRE-70/comment': (res, answer) => { jira.now += 2 * MINUTE; reply(...answer())(res); } };
  assert.deepEqual(said(await run(SAY)), ['not-sent', 'too-late']);
  assert.equal(writes(), 0);
}));

test('S1: "it did not happen" is believed only after the longest time that an attempt can take', withJira({}, async (s) => {
  for (const input of [MOVE, TAKE, SAY]) {
    await staysUnknown(s, input, ago(181 / 60), 'too-early');
    await staysUnknown(s, input, ago(300 / 60), 'too-early');
    if (input !== SAY) assert.deepEqual(said(await s.run(look(input, ago(301 / 60)))), ['not-sent', 'did-not-happen']);
  }
}));

test('what it says of an attempt that may still arrive is a whole sentence', withJira({}, async ({ run }) => {
  assert.equal((await run(look(MOVE, ago(1)))).note, 'It is not there, but the last attempt may still arrive.');
}));

test('a comment that is not there may have been deleted: that it did not arrive is never said, and nothing is sent again', withJira({}, async (s) => {
  const { jira, run } = s;
  await staysUnknown(s, SAY, ago(301 / 60), 'not-seen');
  jira.faults = { [COMMENT]: applied(drop) };
  await run(SAY);
  jira.faults = {};
  jira.comments = [];
  jira.now = NOW + 600 * MINUTE;
  await staysUnknown(s, SAY, ago(0), 'not-seen');
}));

const other = (n, at) => ({ id: String(20000 + n), author: { accountId: 'somebody-else' }, created: new Date(at).toISOString(), body: doc(`Comment ${n}`) });
test('S2: with more new comments than are read, nobody can tell', withJira({}, async (s) => {
  const { jira, run } = s;
  jira.faults = { [COMMENT]: applied(drop) };
  await run(SAY);
  jira.faults = {};
  jira.now = NOW + 5 * MINUTE;
  jira.comments.push(...Array.from({ length: 500 }, (x, n) => other(n, jira.now)));
  await staysUnknown(s, SAY, ago(0), 'too-many-comments');
  // The same number of comments, but the oldest one read is from long before the attempt: all that came after it were read.
  jira.now = NOW + 6 * MINUTE;
  jira.comments = Array.from({ length: 501 }, (x, n) => other(n, NOW - 600 * MINUTE));
  await staysUnknown(s, SAY, ago(0), 'not-seen');
}));

test('S2: a comment that slips between two pages, because a newer one was deleted, is not taken for missing', withJira({}, async (s) => {
  const { jira, run } = s;
  jira.faults = { [COMMENT]: applied(drop) };
  await run(SAY);
  jira.now = NOW + 5 * MINUTE;
  const [ours] = jira.comments;
  jira.faults = { 'GET /issue/PRE-70/comment': (res, answer, req, url) => {
    const first = url.searchParams.get('startAt') === '0';
    if (first) jira.comments = [ours, ...Array.from({ length: 100 }, (x, n) => other(n, jira.now))];
    reply(...answer())(res);
    if (first) jira.comments.pop();
  } };
  await staysUnknown(s, SAY, ago(0), 'too-many-comments');
}));

test('S3: a comment of this account without its mark may be ours', withJira({}, async (s) => {
  const { jira, run } = s;
  jira.faults = { [COMMENT]: applied(drop) };
  await run(SAY);
  Object.assign(jira, { faults: {}, marks: false, now: NOW + 5 * MINUTE });
  await staysUnknown(s, SAY, ago(0), 'unmarked-comment');
  jira.comments[0].body = doc('The same one, given back differently');
  await staysUnknown(s, SAY, ago(0), 'unmarked-comment');
}));

test('a state or a person that was set and then changed back did happen', withJira({}, async (s) => {
  const { jira, run } = s;
  jira.faults = { 'POST /issue/PRE-70/transitions': applied(drop), 'PUT /issue/PRE-70/assignee': applied(drop) };
  for (const input of [MOVE, TAKE]) await run(input);
  Object.assign(jira, { faults: {}, status: 'To Do', assignee: null, now: NOW + 10 * MINUTE });
  for (const input of [MOVE, TAKE]) await staysUnknown(s, input, ago(0), 'changed-since');
  // Without the whole history since the first attempt there is no proof either.
  for (const changelog of [undefined, { total: 200, histories: [{ created: new Date(jira.now).toISOString(), items: [] }] }, { total: 0, histories: 'x' }]) {
    jira.faults = { 'GET /issue/PRE-70': (res, answer) => reply(200, { ...answer()[1], changelog })(res) };
    await staysUnknown(s, MOVE, ago(0), 'history-not-read');
  }
}));

test('a change that another person made as well is there, and it is not said who made it', withJira({}, async ({ jira, run }) => {
  jira.status = 'In Progress';
  assert.deepEqual(said(await run(look(MOVE, ago(5)))), ['done', 'by-anybody']);
}));

/** The time that the caller saves when it starts the program, by its own clock. */
const saved = (jira) => new Date(jira.now + jira.ahead).toISOString().replace('.000', '');
for (const [name, ahead, input] of [['K1', -10, SAY], ['K2', -4, SAY], ['K3', 10, SAY], ['K4', 10, MOVE], ['a new task', -10, MAKE], ['a person', 10, TAKE], ['just over a minute', 61 / 60, SAY]]) {
  test(`${name}: a run whose clock is ${ahead.toFixed(1)} minutes ahead of Jira's sends nothing`, withJira({}, async ({ jira, run, writes }) => {
    jira.ahead = ahead * MINUTE;
    const at = saved(jira);
    assert.deepEqual(said(await run(input)), ['not-sent', 'clocks-differ']);
    assert.equal(writes(), 0);
    assert.equal((await run(look(input, { first: at, last: at }))).call.outcome, 'unknown');
    jira.ahead = 0;
    assert.equal((await run(input)).call.outcome, 'done');
    assert.equal(writes(), 1);
  }));
}

test('K1 and K2 with a clock that is only a little wrong: what may still arrive is not sent again', withJira({}, async (s) => {
  const { jira, run } = s;
  jira.ahead = -59 * 1000;
  const first = saved(jira);
  jira.faults = { [COMMENT]: arrivesLater(jira) };
  assert.equal((await run(SAY)).call.outcome, 'unknown');
  Object.assign(jira, { faults: {}, ahead: 0, now: NOW + 4 * MINUTE });
  await staysUnknown(s, SAY, { first, last: first }, 'too-early');
  jira.late();
  jira.now = NOW + 10 * MINUTE;
  assert.equal((await run({ ...SAY, sentAt: { first, last: first } })).call.outcome, 'done');
  assert.equal(jira.comments.length, 1);
}));

test('K3 and K4 with a clock that is only a little wrong: what arrived is found', withJira({}, async (s) => {
  const { jira, run } = s;
  jira.ahead = 59 * 1000;
  const first = saved(jira);
  jira.faults = { [COMMENT]: applied(drop), 'POST /issue/PRE-70/transitions': applied(drop) };
  for (const input of [SAY, MOVE]) assert.equal((await run(input)).call.outcome, 'unknown');
  jira.comments[0].body = doc('Edited by a person');
  Object.assign(jira, { faults: {}, ahead: 0, status: 'To Do', now: NOW + 20 * MINUTE });
  await staysUnknown(s, SAY, { first, last: first }, 'read-back-differs');
  await staysUnknown(s, MOVE, { first, last: first }, 'changed-since');
}));

test('an answer of Jira without its time proves nothing, and nothing is sent', withJira({}, async ({ jira, run, writes }) => {
  jira.faults = { 'GET /myself': (res, answer) => { res.setHeader('Date', 'not a time'); reply(...answer())(res); } };
  assert.deepEqual(said(await run(SAY)), ['not-sent', 'clocks-differ']);
  assert.equal(writes(), 0);
}));

test('P1: comments that do not come newest first prove nothing', withJira({}, async (s) => {
  const { jira, run } = s;
  jira.comments = Array.from({ length: 500 }, (x, n) => other(n, NOW - 600 * MINUTE + n));
  jira.faults = { [COMMENT]: applied(drop) };
  await run(SAY);
  jira.now = NOW + 10 * MINUTE;
  jira.faults = { 'GET /issue/PRE-70/comment': (res, answer, req, url) => {
    const at = Number(url.searchParams.get('startAt'));
    reply(200, { startAt: at, total: jira.comments.length, comments: jira.comments.slice(at, at + 100) })(res);
  } };
  await staysUnknown(s, SAY, ago(0), 'comments-not-in-order');
}));

test('with two clocks that do not agree no time proves anything', withJira({}, async (s) => {
  s.jira.faults = { 'GET /myself': (res, answer) => { res.setHeader('Date', new Date(NOW - 2 * MINUTE).toUTCString()); reply(...answer())(res); } };
  for (const input of [MOVE, TAKE, SAY]) await staysUnknown(s, input, ago(30), 'clocks-differ');
  s.jira.faults = {};
  for (const input of [MOVE, TAKE]) assert.deepEqual(said(await s.run(look(input, ago(30)))), ['not-sent', 'did-not-happen']);
}));

test('S5: only a connection that was never made is "not sent"', withJira({}, async ({ jira, run, deps, writes }) => {
  const failing = (code, arrives) => async (url, init) => {
    if (init.method === 'GET') return deps.fetchImpl(url, init);
    if (arrives) await deps.fetchImpl(url, init);
    throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('x'), { code }) });
  };
  for (const code of ['ERR_SSL_DECRYPTION_FAILED_OR_BAD_RECORD_MAC', 'ERR_TLS_SESSION_ATTACK', 'EHOSTUNREACH', 'ENETUNREACH', 'ENETDOWN', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'UND_ERR_SOCKET', undefined]) {
    jira.made = [];
    assert.deepEqual(said(await run(MAKE, { fetchImpl: failing(code, true) })), ['unknown', 'no-answer'], String(code));
  }
  jira.made = [];
  const sent = writes();
  for (const code of ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT', 'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'ERR_TLS_CERT_ALTNAME_INVALID']) {
    assert.deepEqual(said(await run(MAKE, { fetchImpl: failing(code, false) })), ['not-sent', 'no-answer'], code);
  }
  assert.equal(writes(), sent);
}));

test('S4: a key that could be a folder elsewhere, or that is of another project, is not passed on', withJira({}, async ({ jira, run }) => {
  const fields = { summary: 'T', status: { name: 'To Do' }, description: null, assignee: null };
  for (const key of ['OTHER-1', '../../x', 'nodash', 'PRE-1/../..', 'PRE-0', 'PRE-', 'pre-1', 'PRE-1\n']) {
    jira.faults = { 'GET /search/jql': reply(200, { isLast: true, issues: [{ key, fields }] }) };
    assert.deepEqual(await run({ ...base, do: 'list', place: `${SITE}/PRE` }).then((r) => [r.state, r.detail]), ['not-read', 'malformed'], key);
  }
  jira.faults = { 'GET /project/search': reply(200, { total: 1, values: [{ key: '../x', name: 'x' }] }) };
  assert.equal((await run({ ...base, do: 'places' })).detail, 'malformed');
}));

test('a task is at most 4 MiB: the newest comments that fit are given, and what is missing is named', withJira({}, async ({ jira, run }) => {
  jira.comments = Array.from({ length: 60 }, (x, n) => ({ ...other(n, NOW + n), body: doc(`${n} ${'"'.repeat(80_000)}`) }));
  const r = await run({ ...base, do: 'read', id: ID }, { limits: { callMs: 5000, totalMs: 20_000 } });
  assert.deepEqual([r.state, r.reason, r.detail], ['partial', 'too-large', 'comments-too-large']);
  assert.ok(JSON.stringify(r.value).length <= 4 * 1024 * 1024);
  assert.equal(r.value.comments.at(-1).id, '20059');
  assert.ok(r.value.unread.includes(`comments before the last ${r.value.comments.length}`));
  jira.faults = { 'GET /issue/PRE-70': (res, answer) => { const b = answer()[1]; reply(200, { ...b, fields: { ...b.fields, labels: Array(60_000).fill('x'.repeat(100)) } })(res); } };
  assert.deepEqual(await run({ ...base, do: 'read', id: ID }).then((x) => [x.state, x.reason, x.detail]), ['not-read', 'too-large', 'task-too-large']);
}));

test('the key sent back in another form is removed as well', withJira({}, async ({ jira, run }) => {
  const key = 'invented>>key??with/signs+1';
  const pair = `${base.email}:${key}`;
  const forms = [key, pair].flatMap((v) => [...['base64', 'base64url', 'hex'].map((how) => Buffer.from(v).toString(how)), Buffer.from(v).toString('base64').replace(/=+$/, ''), Buffer.from(v).toString('hex').toUpperCase()]);
  forms.push(encodeURIComponent(key), encodeURIComponent(key).replace(/%../g, (x) => x.toLowerCase()), key);
  for (const form of forms) {
    jira.faults = { 'GET /issue/PRE-70': (res, answer) => { const b = answer()[1]; reply(200, { ...b, fields: { ...b.fields, summary: `<${form}>` } })(res); } };
    const { value } = await run({ ...base, do: 'read', id: ID }, { readKey: async () => ({ ok: true, value: key }) });
    assert.match(value.fields.title.read, /^<\[key removed\]=*>$/, form);
  }
}));
