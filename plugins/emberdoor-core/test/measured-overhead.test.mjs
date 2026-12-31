/**
 * REQ-BENCH-P-006 (ROADMAP M88): the eager figure compared with the ceiling is the measured one when two
 * sessions are given. The transcripts here are invented: the counts show the sum, they are no result.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { measuredEager } from '../lib/measured-overhead.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

const user = (content, more = {}) => ({ type: 'user', isSidechain: false, version: '2.1.358', message: { role: 'user', content }, ...more });
const reply = (id, [input, cacheCreation, cacheRead], more = {}) => ({ type: 'assistant', isSidechain: false, version: '2.1.358', ...more,
  message: { id, model: more.model ?? 'claude-opus-5-5', usage: { input_tokens: input, output_tokens: 9, cache_creation_input_tokens: cacheCreation, cache_read_input_tokens: cacheRead } } });
const session = (...lines) => lines.map((l) => JSON.stringify(l)).join('\n');
const WITH = session({ type: 'mode' }, user('hello'), reply('a', [10, 9_000, 11_000]), reply('a', [10, 9_000, 11_000]), reply('b', [5, 100, 90_000]));
const WITHOUT = session(user('hello'), reply('c', [10, 4_000, 11_000]));

describe('the measured eager figure', () => {
  test('is the difference between the first replies: input, cache written and cache read', () => {
    assert.deepEqual(measuredEager(WITH, WITHOUT), { tokens: 5_000, withTokens: 20_010, withoutTokens: 15_010, model: 'claude-opus-5-5', claudeCode: '2.1.358' });
  });
  test('a subagent, a line of the program and a reply that no model wrote are not the first reply', () => {
    const text = session(user('other', { isSidechain: true }), reply('s', [1, 1, 1], { isSidechain: true }), user('note', { isMeta: true }), user([{ type: 'text', text: 'hello' }]),
      reply('n', [0, 0, 0], { model: '<synthetic>' }), reply('a', [10, 9_000, 11_000]));
    assert.equal(measuredEager(text, WITHOUT).tokens, 5_000);
  });
  for (const [what, a, b, reason] of [
    ['a file with no reply', session(user('hello')), WITHOUT, /with Emberdoor holds no reply/],
    ['a file that is no transcript', 'not json', WITHOUT, /holds no reply/],
    ['two models', session(user('hello'), reply('a', [1, 1, 1], { model: 'claude-sonnet-5-5' })), WITHOUT, /different models/],
    ['two versions of Claude Code', session(user('hello'), reply('a', [9, 9_000, 11_000], { version: '2.1.332' })), WITHOUT, /different versions/],
    ['two first prompts', session(user('good day'), reply('a', [10, 9_000, 11_000])), WITHOUT, /different first prompts/],
    ['the files in the wrong order', WITHOUT, WITH, /not larger/],
    ['the same file twice', WITH, WITH, /not larger/],
  ]) {
    test(`${what}: no figure, and the reason`, () => {
      const r = measuredEager(a, b);
      assert.match(r.reason, reason);
      assert.equal(r.tokens, undefined);
    });
  }
});

describe('emberdoor tokens --budget --with <file> --without <file>', () => {
  function run(args, eagerTokens) {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'measured-overhead-')));
    roots.push(root);
    fs.mkdirSync(path.join(root, '.git'));
    fs.mkdirSync(path.join(root, '.emberdoor', 'memory', 'facts'), { recursive: true });
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify({ overheadBudget: { eagerTokens } }));
    fs.writeFileSync(path.join(root, 'with.jsonl'), WITH);
    fs.writeFileSync(path.join(root, 'without.jsonl'), WITHOUT);
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR)_/.test(k)));
    return spawnSync(process.execPath, [CLI, 'tokens', '--budget', ...args], { cwd: root, encoding: 'utf8', timeout: 60_000, env: { ...env, HOME: root, USERPROFILE: root, EMBERDOOR_PROJECT_DIR: root } });
  }
  const BOTH = ['--with', 'with.jsonl', '--without', 'without.jsonl'];

  test('the measured figure decides, whatever the estimate says', () => {
    const under = run([...BOTH, '--json'], 5_000);
    assert.equal(under.status, 0, under.stderr);
    const { eager } = JSON.parse(under.stdout);
    assert.deepEqual([eager.tokens, eager.basis, eager.status], [5_000, 'measured', 'within']);
    assert.ok(eager.estimate > 5_000, 'the estimate for every plugin is over this ceiling, and is only shown');
    assert.equal(run(BOTH, 4_999).status, 1);
  });
  test('the text labels it [measured], shows both sessions and what the figure covers', () => {
    const out = run(BOTH, 4_999).stdout;
    assert.match(out, /eager, once per session\s+5,000 tokens {2}\(budget 4,999\) {2}OVER by 1 \[measured\]/);
    assert.match(out, /20,010 with Emberdoor, 15,010 without; claude-opus-5-5, Claude Code 2\.1\.358/);
    assert.match(out, /Everything else that differs between the two sessions is in this figure/);
  });
  test('a file that cannot be read is could-not-measure: the estimate never takes its place', () => {
    const r = run(['--with', 'none.jsonl', '--without', 'without.jsonl'], 1_000_000);
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stdout, /eager, once per session\s+could not measure: none\.jsonl cannot be read \(ENOENT\)/);
  });
  test('one file alone, or an option without its file, is a usage error', () => {
    for (const args of [['--with', 'with.jsonl'], ['--with'], ['--with', '--without', 'without.jsonl'], [...BOTH, '--enabled']]) assert.equal(run(args, 5_000).status, 2, args.join(' '));
  });
});
