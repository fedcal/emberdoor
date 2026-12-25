/**
 * The name of a field is judged like its value, and what is refused is not repeated: not in an answer, not in an error,
 * not in a file or a metric. Every value here is made up and assembled at run time.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs, idText, loadSchema, readConfig, recordMetric, validate, writeFact } from '../lib/emberdoor.mjs';
import { packProblems } from '../lib/pack-rules.mjs';
import { receiptProblems } from '../lib/receipt.mjs';
import { DOCUMENTED_EXAMPLES, SECRETS } from '../lib/secrets.mjs';
import { findSecret, textsOf } from '../lib/write-rules.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

const run = (n) => 'Ab3dEf7h'.repeat(8).slice(0, n);
const VALUES = {
  'aws-access-key': ['AK', 'IA', 'ABCDEFGHIJ234567'], 'aws-secret-key': ['aws_secret_', 'access_key = "', run(40), '"'],
  'github-token': ['gh', 'p_', run(36)], 'anthropic-key': ['sk-', 'ant-', run(30)], 'openai-key': ['sk-', 'proj-', run(30)],
  'stripe-key': ['sk_', 'live_', run(24)], 'slack-token': ['xo', 'xb-', run(20)], 'private-key': ['-----BEGIN ', 'PRIVATE KEY-----'],
  jwt: ['ey', `J${run(20)}`, '.', run(20), '.', run(20)], 'connection-string': ['postgres:', '//app:', run(12), '@db/app'],
};
const value = (id) => VALUES[id].join('');
const TOKEN = value('github-token');

function project(config = {}) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-field-names-')));
  made.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  ensureDirs(root);
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(config));
  return root;
}
/** The whole answer of the server to one message, as text. */
function ask(root, method, params) {
  const input = `${JSON.stringify({ jsonrpc: '2.0', id: 2, method, params })}\n`;
  const r = spawnSync(process.execPath, [path.join(CORE, 'mcp', 'server.mjs')], { cwd: root, env: { ...process.env, EMBERDOOR_PROJECT_DIR: root }, input, encoding: 'utf8' });
  assert.ok(r.stdout, r.stderr);
  return r.stdout;
}
const call = (root, name, args) => ask(root, 'tools/call', { name, arguments: args });
/** Every name and every byte below the state folder. */
function stored(root) {
  return fs.readdirSync(path.join(root, '.emberdoor'), { recursive: true, withFileTypes: true })
    .map((e) => `${e.name}\n${e.isFile() ? fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), 'utf8') : ''}`).join('\n');
}
/** JSON writes some characters with a backslash, so the middle of a value is looked for, not only the whole. */
const holds = (text, secret) => text.includes(secret) || text.includes(run(12)) || text.includes('ABCDEFGHIJ234567');
const finding = (extra) => ({ id: 'f1', severity: 'low', category: 'security', title: 'A finding', summary: 'Text', failureScenario: 'Someone reads it.', location: { file: 'a.txt' }, confidence: 'high', ...extra });
const board = (data, extra) => ({ wave: 'w1', agent: 'tester', schema: 'finding.v1', data, ...extra });

describe('the name of a field is refused like its value', () => {
  for (const { id, label } of SECRETS) {
    test(id, () => {
      const root = project();
      for (const before of ['', '\t', '\n']) {
        for (const data of [finding({ [before + value(id)]: 1 }), [finding({ location: { file: 'a.txt', [before + value(id)]: 'x' } })]]) {
          const answer = call(root, 'blackboard_write', board(data));
          assert.ok(answer.includes(`looks like`) && answer.includes(label), answer);
          assert.equal(fs.existsSync(path.join(root, '.emberdoor', 'blackboard', 'w1')), false);
          assert.equal(holds(answer + stored(root), value(id)), false);
        }
      }
    });
  }

  test('a name and its value are read together', () => {
    const data = finding({ [['aws_secret', 'access_key'].join('_')]: run(40) });
    const answer = call(project(), 'blackboard_write', board(data));
    assert.match(answer, /looks like an AWS secret access key/);
  });

  test('a name at the end of one text and its value in the next, in a list or in the next field', () => {
    const name = ['aws_secret', 'access_key'].join('_');
    for (const data of [finding({ steps: [`${name}:`, run(40)] }), finding({ steps: [`Use this. ${name} =`, run(40)] }), finding({ title: `${name}:`, summary: run(40) })]) {
      const root = project();
      const answer = call(root, 'blackboard_write', board(data));
      assert.match(answer, /looks like an AWS secret access key/);
      assert.equal(holds(answer + stored(root), run(40)), false);
    }
  });

  test('whatever the strings under each other and the JSON gave away is still refused, in any shape', () => {
    // The reading of 0.3.5 to 0.3.7: the strings, one to a line, and the JSON.
    const before = (data) => {
      const strings = [];
      const json = JSON.stringify(data, (_name, v) => { if (typeof v === 'string') strings.push(v); return v; }, 2);
      return findSecret([...strings, json].join('\n'));
    };
    let seed = 7;
    const next = (n) => {
      seed = (seed + 0x6D2B79F5) | 0;
      const a = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      const b = (a + Math.imul(a ^ (a >>> 7), 61 | a)) ^ a;
      return ((b ^ (b >>> 14)) >>> 0) % n;
    };
    const pick = (from) => from[next(from.length)];
    const texts = SECRETS.map(({ id }) => value(id));
    const glue = ['', ' ', '\t', '\n', '"', "'", ':', '=', 'x', '.'];
    /** One credential, sometimes cut in two at any place, among other texts. */
    const pieces = () => {
      const text = pick(texts);
      const cut = next(3) ? text.search(/[=:]/) + 1 : next(text.length);
      const parts = next(3) && cut ? [text.slice(0, cut), text.slice(cut).replace(/^[\s"]+/, '')] : [text];
      return [...(next(2) ? ['Text'] : []), ...parts.map((p, i) => (i ? p : pick(glue) + p)), ...(next(2) ? ['More', 3] : [])];
    };
    const shape = (list, depth) => {
      const items = depth && list.length > 1 && next(2) ? [list[0], shape(list.slice(1), depth - 1)] : list;
      return next(2) ? items : Object.fromEntries(items.map((v, i) => [`${pick(['a', 'title', 'body', 'note'])}${i}`, v]));
    };
    let refused = 0;
    let split = 0;
    for (let i = 0; i < 6000; i += 1) {
      const data = shape(pieces(), 3);
      const old = before(data);
      if (!old) continue;
      refused += 1;
      if (!findSecret(JSON.stringify(data))) split += 1;
      assert.ok(findSecret(textsOf(data)), `shape ${i}, ${old.id}: not refused any more`);
    }
    assert.ok(refused > 2000 && split > 100, `${refused} refused, ${split} of them not by the JSON`);
  });

  test('in an object that takes any name, where no contract would refuse it', () => {
    const review = (metrics) => ({ wave: 'w1', agent: 'tester', schema: 'review.v1', data: { target: 'x', dimension: 'code', verdict: 'pass', findings: [], summary: 'Text', metrics } });
    const root = project();
    assert.match(call(root, 'blackboard_write', review({ [`\t${TOKEN}`]: 1 })), /looks like a GitHub token/);
    assert.equal(holds(stored(root), TOKEN), false);
    assert.match(call(root, 'blackboard_write', review({ files: 3 })), /Wrote /, 'the same document with an ordinary name is written');
  });

  test('in a fact', () => {
    const root = project();
    assert.throws(() => writeFact(root, { title: 'T', body: 'B', [`\t${TOKEN}`]: 1 }), (err) => /looks like/.test(err.message) && !holds(err.message, TOKEN));
    assert.equal(holds(stored(root), TOKEN), false);
  });

  test('the wave names a folder, so it is judged too', () => {
    const root = project();
    const answer = call(root, 'blackboard_write', board(finding(), { wave: TOKEN }));
    assert.match(answer, /looks like a GitHub token/);
    assert.equal(holds(answer + stored(root), TOKEN), false);
  });

  test('ordinary names, documented examples and a switched-off scan are as before', () => {
    assert.match(call(project(), 'blackboard_write', board(finding({ note: 1, token: 2 }))), /unexpected property \\"note\\".*unexpected property \\"token\\"/);
    assert.match(call(project(), 'blackboard_write', board(finding({ [DOCUMENTED_EXAMPLES[0]]: 1 }))), new RegExp(`unexpected property \\\\"${DOCUMENTED_EXAMPLES[0]}`));
    const off = call(project({ secretScan: false }), 'blackboard_write', board(finding({ [TOKEN]: 1 })));
    assert.match(off, /does not satisfy finding\.v1/, 'only the contract refuses it');
    assert.equal(holds(off, TOKEN), false, 'and still does not repeat it');
    assert.match(call(project(), 'blackboard_write', board(finding())), /Wrote /);
  });
});

describe('a message does not repeat it', () => {
  test('the validator, whoever calls it', () => {
    const { schema, dir } = loadSchema('finding.v1');
    const errors = validate(schema, { ...finding(), [`\t${TOKEN}`]: 1 }, { schemaDir: dir }).join('\n');
    assert.match(errors, /unexpected property "/);
    assert.equal(holds(errors, TOKEN), false);
  });

  test('the server, for each text it is given', () => {
    const root = project();
    const bad = finding({ [`\t${TOKEN}`]: 1 });
    fs.writeFileSync(path.join(root, 'a.json'), JSON.stringify(bad));
    const answers = [
      call(root, 'contract_validate', { schema: 'finding.v1', data: bad }), call(root, 'contract_validate', { schema: 'finding.v1', path: 'a.json' }),
      call(root, 'contract_validate', { schema: TOKEN, data: bad }), call(root, 'contract_validate', { schema: 'finding.v1', path: `${TOKEN}.json` }),
      call(root, 'contract_validate', { schema: 'finding.v1', data: bad, agent: TOKEN }), call(root, 'blackboard_write', board(finding(), { schema: TOKEN })),
      call(root, 'memory_search', { query: `where is ${TOKEN}` }), call(root, 'runbook_get', { slug: TOKEN }), call(root, 'blackboard_read', { wave: TOKEN, agent: TOKEN }),
      call(root, 'memory_write', { title: 'T', body: 'B', type: 'domain', cwd: TOKEN }), call(root, TOKEN, {}),
      ask(root, 'resources/read', { uri: `emberdoor://${TOKEN}` }), ask(root, TOKEN, {}),
    ];
    answers.forEach((answer, i) => assert.equal(holds(answer, TOKEN), false, `answer ${i}: ${answer.slice(0, 200)}`));
    assert.equal(holds(stored(root), TOKEN), false, 'nor in a metric');
  });

  test('the hook that looks at a written artifact', () => {
    const root = project();
    const file = path.join(root, '.emberdoor', 'blackboard', 'w1', 'a.json');
    fs.mkdirSync(path.dirname(file));
    const whole = { ...finding(), schema: 'finding.v1', producedBy: 't' };
    for (const text of [JSON.stringify({ ...whole, [`\t${TOKEN}`]: 1 }), JSON.stringify({ schema: TOKEN }), TOKEN, JSON.stringify(TOKEN), `{"a": ${TOKEN}`]) {
      fs.writeFileSync(file, text);
      const input = JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Write', cwd: root, tool_input: { file_path: file } });
      const r = spawnSync(process.execPath, [path.join(CORE, 'hooks', 'validate-contract.mjs')], { cwd: root, input, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
      assert.match(r.stdout, /Emberdoor: /);
      assert.equal(holds(r.stdout + r.stderr, run(8)), false, r.stdout);
      assert.equal(r.stdout.includes(TOKEN.slice(0, 8)), false, 'nor a part of it');
    }
  });

  test('the command that validates a file', () => {
    const file = path.join(project(), 'a.json');
    for (const text of [`{"a": ${TOKEN}`, JSON.stringify({ [`\t${TOKEN}`]: 1 })]) {
      fs.writeFileSync(file, text);
      const r = spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'validate', 'finding.v1', file], { encoding: 'utf8' });
      assert.equal(r.status, 1);
      assert.match(r.stderr, /INVALID against finding\.v1/);
      assert.equal(r.stderr.includes(TOKEN.slice(0, 8)), false, r.stderr);
    }
  });

  test('the rules of a receipt name only what has the form of a kind or of a criterion', () => {
    // No detector knows this one: a free text is not repeated, whatever it looks like.
    const plain = ['correct', 'horse', 'battery'].join('-');
    const receipt = { schema: 'receipt.v1', state: 'verified', commands: [], limitations: [], claim: { requires: ['test', plain, TOKEN] }, acceptance: { requirement: 'R-1', met: [], unmet: ['AC-1', plain, TOKEN], unverified: ['AC-2', plain, TOKEN] } };
    const said = receiptProblems(receipt).join('\n');
    for (const part of ['(test and 2 not shown)', '(AC-1 and 2 not shown)', '(AC-2 and 2 not shown)']) assert.ok(said.includes(part), said);
    const root = project();
    fs.mkdirSync(path.join(root, '.emberdoor', 'blackboard', 'w1'));
    const file = path.join(root, '.emberdoor', 'blackboard', 'w1', 'a.json');
    fs.writeFileSync(file, JSON.stringify(receipt));
    const input = JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Write', cwd: root, tool_input: { file_path: file } });
    const hook = spawnSync(process.execPath, [path.join(CORE, 'hooks', 'validate-contract.mjs')], { cwd: root, input, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
    for (const text of [said, call(root, 'contract_validate', { schema: 'receipt.v1', data: receipt }), hook.stdout]) {
      assert.match(text, /not shown/);
      assert.equal(holds(text, TOKEN) || text.includes(plain), false, text);
    }
  });

  test('the name of a file, and the folder of a wave when the scan is off', () => {
    const root = project({ secretScan: false });
    const dir = path.join(root, '.emberdoor', 'blackboard', 'w1');
    fs.mkdirSync(dir);
    const file = path.join(dir, `${TOKEN}.json`);
    for (const text of ['{', '[]', JSON.stringify({ schema: 'finding.v1' })]) {
      fs.writeFileSync(file, text);
      const input = JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Write', cwd: root, tool_input: { file_path: file } });
      const r = spawnSync(process.execPath, [path.join(CORE, 'hooks', 'validate-contract.mjs')], { cwd: root, input, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
      assert.match(r.stdout, /Emberdoor: \(not shown/);
      assert.equal(holds(r.stdout, TOKEN), false, r.stdout);
    }
    const answer = call(root, 'blackboard_write', board(finding(), { wave: TOKEN }));
    assert.match(answer, /Wrote \(not shown/);
    assert.equal(holds(answer, TOKEN), false);
  });

  test('token budgets, and every field of a pack', () => {
    const { issues } = readConfig(project({ tokenBudgets: { [TOKEN]: { tokens: 0 }, a: { tokens: 1, mode: TOKEN }, [`${TOKEN}b`]: { tokens: 1, scope: 'x' }, wave2: { tokens: 0 } } }));
    assert.equal(issues.filter((i) => i.includes('tokenBudgets')).length, 4, issues.join('\n'));
    assert.ok(issues.some((i) => i.includes('tokenBudgets.wave2.tokens')));
    const control = { controlId: TOKEN, theme: TOKEN, severity: TOKEN, instrument: 'x', requirement: 'x', appliesWhen: { allOf: [TOKEN] } };
    const pack = packProblems({ pack: { id: TOKEN }, controls: [control] }, { file: 'eu.json' }).map((p) => p.message);
    assert.ok(pack.length >= 6);
    assert.ok(pack.some((m) => m === 'pack header missing "name"'), 'an ordinary message is as it was');
    assert.equal(holds([...issues, ...pack].join('\n'), TOKEN), false);
  });

  test('the settings and the packs', () => {
    const root = project({ [TOKEN]: 1, memoryRetrieval: { [TOKEN]: 1, maxFacts: { [`\t${TOKEN}`]: TOKEN } }, tddx: 1, secretScan: [`\n${TOKEN}`] });
    const { issues } = readConfig(root);
    assert.ok(issues.length >= 5, issues.join('\n'));
    assert.ok(issues.some((i) => i.includes('"tddx"')), 'an ordinary name is still shown');
    const pack = packProblems({ pack: { [TOKEN]: 1 }, controls: [{ [TOKEN]: 1 }], [TOKEN]: 1 }).concat(packProblems({ schema: `\t${TOKEN}` })).map((p) => p.message);
    assert.equal(holds([...issues, ...pack].join('\n'), TOKEN), false);
  });

  test('a metric keeps no name that holds one', () => {
    const root = project();
    recordMetric(root, { kind: 'x', tool: TOKEN, agent: TOKEN, model: TOKEN });
    assert.equal(holds(stored(root), TOKEN), false);
    assert.deepEqual([idText(TOKEN), idText('Write'), idText('')], ['other', 'Write', 'none']);
  });
});
