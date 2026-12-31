// The outbound copy gate, the voice profile and the approval ledger (ROADMAP M25).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { approve } from '../lib/approvals.mjs';
import { copyFindings, records } from '../lib/copy-rule.mjs';
import { PLUGIN, put, run, tmp } from './helpers.mjs';

const config = (marketing, more = {}) => ({ marketing, ...more });
const project = (files = {}, marketing = { paths: { copy: ['marketing'] } }) => {
  const root = tmp();
  put(root, '.emberdoor/config.json', config(marketing));
  for (const [name, data] of Object.entries(files)) put(root, name, data);
  return root;
};
function hook(name, root, payload) {
  const input = typeof payload === 'string' ? payload : JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', ...payload });
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'hooks', name)], { input, encoding: 'utf8', cwd: root });
  const out = r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null;
  return { code: r.status, decision: out?.permissionDecision ?? null, reason: out?.permissionDecisionReason ?? '', err: r.stderr };
}
const write = (root, file, content) => hook('guard-copy.mjs', root, { tool_name: 'Write', tool_input: { file_path: path.join(root, file), content } });
const row = (text) => ({ text, source: { url: 'https://example.com/measure', checkedOn: '2026-01-10' } });

describe('copy gate', () => {
  test('a claim with no claim row is asked about, in a declared copy path only', () => {
    const root = project();
    const asked = write(root, 'marketing/landing.md', 'The only tool for this.');
    assert.equal(asked.decision, 'ask');
    assert.match(asked.reason, /no claim row/);
    for (const elsewhere of ['docs/landing.md', 'marketing/test/fixtures/landing.md', 'marketing/copy.mjs']) {
      assert.deepEqual([write(root, elsewhere, 'The only tool for this.').code, write(root, elsewhere, 'The only tool for this.').decision], [0, null], elsewhere);
    }
  });

  test('a claim row with a source and a day settles it; a row without them does not', () => {
    const settled = project({ 'marketing/claims.json': [row('The only tool for this')] });
    assert.equal(write(settled, 'marketing/a.md', 'The only tool for this.').decision, null);
    const bare = project({ 'marketing/claims.json': [{ text: 'The only tool for this' }] });
    assert.equal(write(bare, 'marketing/a.md', 'The only tool for this.').decision, 'ask');
  });

  test('off until declared, off by its flag, silent before init; unreadable input is denied once armed', () => {
    const undeclared = project({}, {});
    assert.equal(write(undeclared, 'marketing/a.md', 'The only one.').decision, null);
    assert.equal(hook('guard-copy.mjs', undeclared, '{').code, 0);
    const off = project({}, { paths: { copy: ['marketing'] }, copyGuard: false });
    assert.equal(write(off, 'marketing/a.md', 'The only one.').decision, null);
    const bare = tmp();
    assert.equal(write(bare, 'marketing/a.md', 'The only one.').decision, null);
    const armed = project();
    for (const input of ['', '{', '[]', '{"cwd":1}']) {
      const r = spawnSync(process.execPath, [path.join(PLUGIN, 'hooks', 'guard-copy.mjs')], { input, encoding: 'utf8', cwd: armed });
      assert.equal(r.status, 2, JSON.stringify(input));
      assert.equal(r.stdout, '');
    }
  });

  test('an Edit asks about the lines it adds, not about those that were there', () => {
    const root = project();
    const edit = (old, next) => hook('guard-copy.mjs', root, { tool_name: 'Edit', tool_input: { file_path: path.join(root, 'marketing/a.md'), old_string: old, new_string: next } });
    assert.equal(edit('The only one.\nHello', 'The only one.\nHello there').decision, null);
    assert.equal(edit('Hello', 'Hello, 40% faster').decision, 'ask');
  });

  test('a comparison with a competitor of the register asks and leaves a signal; an expired row asks', () => {
    const register = (retrievedOn) => ({ expiryDays: { default: 90 }, claims: [{ competitor: 'Acme', claim: 'has no export', source: 'https://example.com/a', retrievedOn, grade: 'B' }] });
    const today = new Date().toISOString().slice(0, 10);
    const root = project({ 'marketing/competitors.json': register(today) });
    assert.match(write(root, 'marketing/a.md', 'Unlike Acme, it exports your data.').reason, /comparative/);
    const signals = JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/blackboard/marketing/marketing-copy.signals.json'), 'utf8'));
    assert.deepEqual([signals.length, signals[0].suggestedOwner, signals[0].basis], [1, 'emberdoor-legal', 'observed']);
    assert.equal(write(root, 'marketing/a.md', 'We read what Acme publishes.').decision, null);
    const old = project({ 'marketing/competitors.json': register('2020-01-01') });
    assert.match(write(old, 'marketing/a.md', 'We read what Acme publishes.').reason, /expired/);
  });

  test('the corpus: every claim asked about, and the false alarms printed', (t) => {
    const corpus = JSON.parse(fs.readFileSync(new URL('./fixtures/copy-corpus.json', import.meta.url), 'utf8'));
    const known = records(tmp());
    const alarms = corpus.benign.filter((text) => copyFindings(text, known).length);
    t.diagnostic(`false alarms: ${alarms.length} of ${corpus.benign.length} benign texts`);
    for (const text of alarms) t.diagnostic(`false alarm: ${JSON.stringify(text)}`);
    assert.deepEqual(corpus.claims.filter((text) => !copyFindings(text, known).length), []);
    assert.ok(alarms.length <= corpus.benign.length / 4, alarms.join(' | '));
  });
});

describe('voice profile', () => {
  const voice = { format: 'voice.v1', action: 'block', traits: [{ trait: 'plain', samples: ['marketing/sample.md'] }], banned: [{ phrase: 'game changer' }, { pattern: 'synerg\\w+' }] };

  test('a banned phrase in a draft ends the batch check with 1, its line and the pattern', () => {
    const root = project({ '.emberdoor/voice.json': voice, 'marketing/draft.md': 'Hello.\nA game changer for you.' });
    const r = run('check-copy.mjs', ['--root', root]);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /marketing\/draft\.md:2.*game changer/);
  });

  test('clean copy ends it with 0; a profile that cannot be read with 2; no copy path with 2', () => {
    const clean = project({ '.emberdoor/voice.json': voice, 'marketing/draft.md': 'Hello.' });
    assert.equal(run('check-copy.mjs', ['--root', clean]).code, 0);
    const broken = project({ '.emberdoor/voice.json': '{', 'marketing/draft.md': 'Hello.' });
    assert.equal(run('check-copy.mjs', ['--root', broken]).code, 2);
    assert.equal(run('check-copy.mjs', ['--root', tmp()]).code, 2);
  });

  test('--links lists what the copy and the claim file cite', () => {
    const root = project({ 'marketing/claims.json': [row('x')], 'marketing/a.md': 'See https://example.com/page.' });
    const r = run('check-copy.mjs', ['--root', root, '--links']);
    assert.match(r.out, /cited: https:\/\/example\.com\/measure/);
    assert.match(r.out, /cited: https:\/\/example\.com\/page/);
  });
});

describe('state folder, expiry and length', () => {
  test('the voice profile of a project that keeps its state in .foundry/', () => {
    const root = tmp();
    put(root, '.foundry/config.json', config({ paths: { copy: ['marketing'] } }));
    put(root, '.foundry/voice.json', { format: 'voice.v1', banned: [{ phrase: 'game changer' }] });
    assert.match(write(root, 'marketing/a.md', 'A game changer.').reason, /banned/);
  });

  test('a register row with no expiry is asked about', () => {
    const root = project({ 'marketing/competitors.json': { claims: [{ competitor: 'Acme', claim: 'x', source: 'https://example.com/a', retrievedOn: '2026-01-01' }] } });
    assert.match(write(root, 'marketing/a.md', 'We read what Acme publishes.').reason, /no expiry/);
  });

  test('a long text is read in part and asked about, within the time of the hook', () => {
    const root = project();
    const small = write(root, 'marketing/a.md', 'Up 40% now. '.repeat(100));
    const r = write(root, 'marketing/a.md', 'Up 40% now. '.repeat(20_000));
    assert.equal(small.decision, 'ask');
    assert.match(r.reason, /too-long/);
    const started = Date.now();
    write(root, 'marketing/a.md', 'Up 40% now. '.repeat(20_000));
    assert.ok(Date.now() - started < 8000, `${Date.now() - started} ms`);
  });
});

describe('approval ledger', () => {
  const outbound = { outbound: { requireApproval: { chat: ['mcp__chat__send', 'mcp__mail__*'] } } };
  const draft = 'The release is out. Read the notes.';
  const send = (root, text, tool = 'mcp__chat__send', more = {}) => hook('guard-outbound.mjs', root, { tool_name: tool, tool_input: { text, channel: 'general', ...more } });
  const approved = (files = {}, marketing = outbound) => {
    const root = project({ 'marketing/draft.md': draft, ...files }, marketing);
    approve(root, { draft: 'marketing/draft.md', channel: 'chat', to: 'general', by: 'Ada', preparedBy: 'agent' });
    return root;
  };

  test('a send with no approval is denied; with one it passes once, leaving one receipt', () => {
    const root = project({ 'marketing/draft.md': draft }, outbound);
    assert.match(send(root, draft).reason, /no approval/);
    assert.equal(send(root, draft).decision, 'deny');
    approve(root, { draft: 'marketing/draft.md', channel: 'chat', to: 'general', by: 'Ada', preparedBy: 'agent' });
    assert.deepEqual([send(root, draft).decision, send(root, draft).decision], [null, 'deny']);
    assert.equal(fs.readdirSync(path.join(root, '.emberdoor/outbound/receipts')).length, 1);
  });

  test('a text changed after the approval is refused: approval epoch mismatch', () => {
    assert.match(send(approved(), `${draft} Now.`).reason, /approval epoch mismatch/);
  });

  test('two sends at once: one passes, one receipt', async () => {
    const root = approved();
    const { spawn } = await import('node:child_process');
    const one = () => new Promise((resolve) => {
      const child = spawn(process.execPath, [path.join(PLUGIN, 'hooks', 'guard-outbound.mjs')], { cwd: root });
      let out = '';
      child.stdout.on('data', (chunk) => { out += chunk; });
      child.on('close', () => resolve(out));
      child.stdin.end(JSON.stringify({ cwd: root, tool_name: 'mcp__mail__send', tool_input: { text: draft, channel: 'general' } }));
    });
    const answers = await Promise.all([one(), one(), one()]);
    assert.equal(answers.filter((a) => a === '').length, 1, answers.join('\n'));
    assert.equal(fs.readdirSync(path.join(root, '.emberdoor/outbound/receipts')).length, 1);
  });

  test('text in a field the gate does not read, and another recipient, are refused', () => {
    for (const more of [{ blocks: [{ type: 'section', text: 'x' }] }, { attachments: [{ text: 'x' }] }, { footer: 'x' }, { body: { html: 'x' } }]) {
      assert.match(send(approved(), draft, 'mcp__chat__send', more).reason, /does not read/, JSON.stringify(more));
    }
    assert.match(send(approved(), draft, 'mcp__chat__send', { channel: 'everyone' }).reason, /another recipient/);
    assert.match(send(approved(), draft, 'mcp__chat__send', { cc: ['x@example.com'] }).reason, /another recipient/);
    assert.equal(send(approved(), draft, 'mcp__chat__send', { reply_broadcast: true }).decision, null);
  });

  test('a number is a recipient under an address key and refused elsewhere; a list in one text is split', () => {
    assert.match(send(approved(), draft, 'mcp__chat__send', { chat_id: 999 }).reason, /another recipient/);
    assert.match(send(approved(), draft, 'mcp__chat__send', { template_id: 42 }).reason, /does not read/);
    for (const [list, args] of [['123', { chat_id: 123 }], ['a@example.com,b@example.com', { to: 'a@example.com, b@example.com' }]]) {
      const root = project({ 'marketing/draft.md': draft }, outbound);
      approve(root, { draft: 'marketing/draft.md', channel: 'chat', to: list, by: 'Ada', preparedBy: 'agent' });
      assert.equal(hook('guard-outbound.mjs', root, { tool_name: 'mcp__chat__send', tool_input: { text: draft, ...args } }).decision, null, list);
    }
  });

  test('a tool not declared, and a project that declares none, are left alone', () => {
    assert.equal(send(approved(), 'anything', 'mcp__chat__read').decision, null);
    assert.equal(send(project(), 'anything').decision, null);
    assert.equal(hook('guard-outbound.mjs', project(), '{').code, 0);
    assert.equal(hook('guard-outbound.mjs', approved(), '{').code, 2);
  });

  test('a voice profile with action block refuses a banned phrase even when approved', () => {
    const banned = 'A game changer.';
    const root = approved({ 'marketing/draft.md': banned, '.emberdoor/voice.json': { format: 'voice.v1', action: 'block', banned: [{ phrase: 'game changer' }] } });
    assert.match(send(root, banned).reason, /voice profile refuses/);
  });

  test('the preparer does not approve at enterprise scale, and approving needs a terminal', () => {
    const root = project({ 'marketing/draft.md': draft }, outbound);
    assert.throws(() => approve(root, { draft: 'marketing/draft.md', channel: 'chat', to: 'general', by: 'Ada', preparedBy: 'ada', two: true }), /may not approve/);
    const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'approve-message.mjs'), 'marketing/draft.md', '--channel', 'chat', '--by', 'Ada', '--prepared-by', 'agent', '--root', root], { input: '', encoding: 'utf8' });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /terminal/);
  });
});
