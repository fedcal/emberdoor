/** What an engagement used, by department, agent and model, and what it does not say (ROADMAP M114, REQ-CONS-ORG-024, -026). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { engagementCommand } from '../lib/engagement-cli.mjs';
import { cleanUp, put, temp } from './helpers/decision-project.mjs';

after(cleanUp);
const PERSON = 'Ada Neri';
const T0 = Date.now() - 10 * 86_400_000;
const at = (min) => new Date(T0 + min * 60_000).toISOString();
const PRICES = '.emberdoor/economics/pricing.json';
const price = (n) => ({ inputPerMTok: n, outputPerMTok: 2 * n, cacheWritePerMTok: n, cacheReadPerMTok: n });

async function run(root, args, now = new Date()) {
  const lines = [];
  const code = await engagementCommand(args, { root, now, out: (s) => lines.push(s), errOut: (s) => lines.push(s), io: { env: {}, interactive: true, ask: async () => args[1] } });
  return { code, text: lines.join('\n') };
}
async function open(root, id, fields = {}) {
  assert.equal((await run(root, ['open', put(root, 'request.json', { title: 'Secret plan', request: { text: 'Secret words', decisionOwner: PERSON }, departments: ['emberdoor-dev'], ...fields })], new Date(T0))).code, 0);
  assert.equal((await run(root, ['accept', id, '--by', PERSON], new Date(T0))).code, 0);
}
async function project(events, fields) {
  const root = temp('cost-');
  put(root, '.emberdoor/config.json', {});
  await open(root, 'eng-0001', fields);
  put(root, '.emberdoor/metrics/events.jsonl', events.map((e) => `${JSON.stringify(e)}\n`).join(''));
  return root;
}
const use = (more) => ({ ts: at(0), kind: 'usage', source: 'otel', session: 's1', model: 'm-one', engagement: 'eng-0001', ...more });
const EVENTS = [
  use({ agent: 'emberdoor-dev:spring-engineer', input: 100, output: 10 }),
  use({ agent: 'emberdoor-dev:angular-engineer', input: 50, output: 5, cacheRead: 5, model: 'm-two' }),
  use({ agent: 'emberdoor-legal:privacy-engineer', input: 30 }),
  use({ engagement: undefined, wave: 'eng-0001.build', input: 7 }),
  use({ engagement: 'eng-0002', input: 1000 }),
  use({ wave: 'eng-0002.build', input: 2000 }),
  use({ engagement: undefined, input: 4000 }),
  use({ source: 'transcript', input: 9000 }),
  { ts: at(1), kind: 'subagent_return', agent: 'emberdoor-dev:spring-engineer', tokens: 40, engagement: 'eng-0001' },
];
const cost = async (root) => { const r = await run(root, ['cost', 'eng-0001', '--json']); return { ...r, doc: JSON.parse(r.text.slice(0, r.text.lastIndexOf('}') + 1)) }; };
const pairs = (rows) => rows.map((r) => [r.id, r.tokens]);

test('the totals by department, agent and model equal the records, each one measured; the rest is not counted', async () => {
  const { doc, code } = await cost(await project(EVENTS));
  assert.equal(code, 0);
  assert.deepEqual(pairs(doc.byDepartment), [['emberdoor-dev', 170], ['emberdoor-legal', 30], ['the main session or an unknown agent', 7]]);
  assert.deepEqual(pairs(doc.byAgent), [['emberdoor-dev:spring-engineer', 110], ['emberdoor-dev:angular-engineer', 60], ['emberdoor-legal:privacy-engineer', 30], ['no agent named', 7]]);
  assert.deepEqual(pairs(doc.byModel), [['m-one', 147], ['m-two', 60]]);
  assert.equal(doc.total.tokens, 207);
  for (const r of [doc.total, ...doc.byDepartment, ...doc.byAgent, ...doc.byModel]) assert.equal(r.basis, 'measured');
  assert.deepEqual([doc.returned.tokens, doc.returned.basis], [40, 'estimated'], 'what agents sent back is told apart, and never added');
});

test('an exported record that names no engagement does not hide the transcript of its session, which does', async () => {
  const session = (more) => project([use({ engagement: undefined, input: 4000 }), use({ source: 'transcript', input: 9000 }), ...more]).then(cost).then((r) => r.doc.total.tokens);
  assert.equal(await session([]), 9000);
  assert.equal(await session([use({ input: 100 })]), 100, 'once the export names it, the session is counted from the export');
});

test('with no price file every money line is UNPRICED and none is 0; so is a model whose price nobody filled in', async () => {
  const root = await project(EVENTS);
  const { doc } = await cost(root);
  for (const r of [doc.total, ...doc.byDepartment, ...doc.byAgent, ...doc.byModel]) assert.equal(r.money, '<<UNPRICED>>');
  assert.match((await run(root, ['cost', 'eng-0001'])).text, /<<UNPRICED>>/);
  put(root, PRICES, { currency: 'EUR', source: 'x', asOf: new Date().toISOString().slice(0, 10), models: { 'm-one': price(1000), 'm-two': price(0) } });
  const priced = (await cost(root)).doc;
  assert.deepEqual(priced.byModel.map((r) => [r.id, r.money]), [['m-one', 0.157], ['m-two', '<<UNPRICED>>']]);
  assert.equal(priced.total.money, '<<UNPRICED>>', 'a part of a sum is not the sum');
  assert.deepEqual([priced.currency, priced.unpriced], ['EUR', ['m-two']]);
  put(root, PRICES, { currency: 'EUR', source: 'x', asOf: '2020-01-01', models: { 'm-one': price(1000), 'm-two': { ...price(1000), cacheReadPerMTok: 0 } } });
  const text = (await run(root, ['cost', 'eng-0001'])).text;
  assert.match(text, /prices were read on 2020-01-01/);
  assert.match(text, /m-two.*<<UNPRICED>>/, 'it read from the cache, and that price is missing');
  put(root, PRICES, '{');
  const broken = await run(root, ['cost', 'eng-0001']);
  assert.equal(broken.code, 2);
  assert.match(broken.text, /could not measure: .*pricing\.json/);
});

test('records that start after the acceptance are partial, with the gap; no record at all is not a cost of nothing', async () => {
  const late = await project([use({ ts: at(180), input: 5 })]);
  const { doc } = await cost(late);
  assert.deepEqual(doc.partial, { accepted: at(0), first: at(180), minutes: 180 });
  assert.match((await run(late, ['cost', 'eng-0001'])).text, /partial: the first record is 180 minutes after the acceptance/);
  assert.equal((await cost(await project(EVENTS))).doc.partial, null);
  const none = await run(await project([use({ engagement: 'eng-0002', input: 5 })]), ['cost', 'eng-0001']);
  assert.equal(none.code, 2);
  assert.match(none.text, /could not measure: no usage record names eng-0001/);
  assert.doesNotMatch(none.text, /\b0 tokens/);
});

test('the engagement at work is the last accepted or resumed; holding or closing it leaves none', async () => {
  const root = await project([]);
  const active = () => { try { return fs.readFileSync(path.join(root, '.emberdoor/metrics/active-engagement'), 'utf8').trim(); } catch { return ''; } };
  assert.equal(active(), 'eng-0001');
  await open(root, 'eng-0002');
  assert.equal(active(), 'eng-0002');
  await run(root, ['hold', 'eng-0001', '--reason', 'wait']);
  assert.equal(active(), 'eng-0002', 'holding another one changes nothing');
  assert.equal((await run(root, ['use', 'eng-0001'])).code, 1, 'work on hold is not worked on');
  await run(root, ['resume', 'eng-0001']);
  assert.equal(active(), 'eng-0001');
  assert.equal((await run(root, ['use', 'eng-0002'])).code, 0);
  assert.equal(active(), 'eng-0002');
  assert.equal((await run(root, ['close', 'eng-0002', '--by', PERSON, '--nothing-learned', 'small'])).code, 0);
  assert.equal(active(), '');
});

test('the seven indicators equal what the records say, each with its n; a figure that does not exist is null and says why', async () => {
  const root = await project(EVENTS, { budget: { tokens: 414 }, deliverables: [{ id: 'a', kind: 'text', path: 'a.txt' }, { id: 'b', kind: 'text', path: 'b.txt' }] });
  const r = await run(root, ['status', 'eng-0001', '--indicators', '--json']);
  const all = JSON.parse(r.text.slice(0, r.text.lastIndexOf('}') + 1)).indicators;
  assert.deepEqual(all.map((i) => [i.name, i.value, i.n]), [
    ['share of emberdoor-dev', 170, 207], ['share of emberdoor-legal', 30, 207], ['share of the main session or an unknown agent', 7, 207],
    ['tokens for each deliverable', 207, 2], ['reviews passed the first time', 0, 0], ['agents that left an artifact', null, null],
    ['days until an answer, median', null, 0], ['oldest unanswered hand-over, in days', null, 0], ['budget used', 207, 414],
  ]);
  const text = (await run(root, ['status', 'eng-0001', '--indicators'])).text;
  assert.match(text, /agents that left an artifact: could not measure \(orchestration report not available/);
});
