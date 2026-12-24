// ROADMAP M102, decision D72: the same standing instruction in enough distinct sessions becomes a rule.
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs, paths, listFacts, activeFacts, readConfig, loadSchema, validate } from '../lib/foundry.mjs';
import { correctionKey, listCandidates, recordCorrections } from '../lib/corrections.mjs';
import { isStandingInstruction, promoteRepeated } from '../lib/learning.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RULE = "Don't use mocks for the database tests.";
const DAY = (n) => new Date(`2026-12-0${n}T10:00:00Z`);

let root;
beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-learn-')); ensureDirs(root); });
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const say = (sentence, session, day = 1) => recordCorrections(root, [sentence], DAY(day), session);
const hook = (prompt, session_id) => {
  const r = spawnSync('node', [path.join(PLUGIN, 'hooks', 'prompt-context.mjs')], { input: JSON.stringify({ cwd: root, prompt, session_id }), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
};
const setConfig = (value) => fs.writeFileSync(paths(root).config, JSON.stringify(value));

describe('counting sessions', () => {
  test('one session counts once, however often it repeats the words', () => {
    for (let i = 0; i < 5; i += 1) say(RULE, 'session-a');
    assert.deepEqual(listCandidates(root).map((c) => c.sessions.map((s) => s.id)), [['session-a']]);
    assert.deepEqual(promoteRepeated(root, 3), []);
  });
  test('case, spacing, the apostrophe and the final stop do not make another correction', () => {
    assert.equal(correctionKey('Don’t  use mocks for the database tests'), correctionKey(RULE));
    say(RULE, 'a'); say('don’t use  mocks for the database tests', 'b');
    assert.equal(listCandidates(root).length, 1);
    assert.equal(listCandidates(root)[0].sessions.length, 2);
  });
  test('other words are another correction', () => {
    say(RULE, 'a'); say("Don't use mocks for the payment tests.", 'b');
    assert.equal(listCandidates(root).length, 2);
  });
  test('a missing or malformed session id counts for nothing', () => {
    for (const id of [undefined, null, '', 'a b', '../x', { a: 1 }, 'x'.repeat(65)]) say(RULE, id);
    assert.deepEqual(listCandidates(root)[0].sessions, []);
  });
});

describe('what may become a rule', () => {
  for (const s of [RULE, 'From now on, always run the linter before committing.', 'Never commit to main directly.', 'Da ora in poi usa sempre pnpm.', 'Non usare i mock per i test del database.', 'Smetti di aggiungere riassunti alla fine.']) {
    test(`standing: ${s}`, () => assert.equal(isStandingInstruction(s), true));
  }
  for (const s of ["That's not what I asked for.", 'No, that is wrong, use the old API.', "Don't do that again please.", 'Never touch this file again.', 'Non fare così la prossima volta.', 'Actually, use pnpm instead of npm.', "Don't write to anna.rossi@example.com about it.", "Don't use mysql://[REDACTED]@localhost/db here."]) {
    test(`stays with the curator: ${s}`, () => {
      assert.equal(isStandingInstruction(s), false);
      ['a', 'b', 'c', 'd'].forEach((id) => say(s, id));
      assert.deepEqual(promoteRepeated(root, 3), []);
      assert.equal(listFacts(root).length, 0);
      assert.equal(listCandidates(root).length, 1, 'it is still there for the curator');
    });
  }
});

describe('writing the rule', () => {
  test('the third session writes one valid fact that names the three sessions', () => {
    say(RULE, 'sess-1', 1); say(RULE, 'sess-2', 2);
    assert.deepEqual(promoteRepeated(root, 3, DAY(2)), []);
    say(RULE, 'sess-3', 3);
    const [rule, ...more] = promoteRepeated(root, 3, DAY(3));
    assert.equal(more.length, 0);
    assert.deepEqual(rule.sessions, ['sess-1', 'sess-2', 'sess-3']);
    const [fact] = activeFacts(root);
    assert.equal(fact.id, rule.id);
    for (const id of rule.sessions) assert.ok(fact.body.includes(`\`${id}\``), id);
    assert.match(fact.body, /Nobody has reviewed it/);
    assert.match(fs.readFileSync(paths(root).index, 'utf8'), /mocks for the database tests/);
    const { schema, dir } = loadSchema('fact.v1');
    const { file, ...data } = fact;
    assert.deepEqual(validate(schema, data, { schemaDir: dir }), []);
    assert.equal(listCandidates(root).length, 0);
  });
  test('a rule a person deleted is not written again', () => {
    ['a', 'b', 'c'].forEach((s) => say(RULE, s));
    const [rule] = promoteRepeated(root, 3);
    fs.rmSync(path.join(paths(root).facts, `${rule.id}.md`));
    ['d', 'e', 'f'].forEach((s) => say(RULE, s));
    assert.deepEqual(promoteRepeated(root, 3), []);
    assert.equal(listFacts(root).length, 0);
  });
  test('an expired fact with that title is not brought back, also when the scratch folder was emptied', () => {
    ['a', 'b', 'c'].forEach((s) => say(RULE, s));
    const [rule] = promoteRepeated(root, 3);
    const file = path.join(paths(root).facts, `${rule.id}.md`);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^expires:.*$/m, 'expires: 2020-01-01'));
    fs.rmSync(path.join(paths(root).scratch, 'corrections'), { recursive: true });
    ['d', 'e', 'f'].forEach((s) => say(RULE, s));
    assert.deepEqual(promoteRepeated(root, 3), []);
    assert.equal(listFacts(root).length, 1);
  });
  test('two long corrections with the same beginning get two titles within the schema limit', () => {
    const long = "Don't use the shared staging database when you run the integration tests of the billing module";
    ['a', 'b', 'c'].forEach((s) => { say(`${long} on Monday.`, s); say(`${long} on Friday.`, s); });
    const titles = promoteRepeated(root, 3).map((r) => r.title);
    assert.equal(new Set(titles).size, 2);
    assert.ok(titles.every((t) => t.length <= 80));
  });
});

describe('the setting', () => {
  test('0 switches it off, 1 is refused, the default is 3', () => {
    assert.equal(readConfig(root).config.learning.correctionSessions, 3);
    setConfig({ learning: { correctionSessions: 1 } });
    const { config, issues } = readConfig(root);
    assert.equal(config.learning.correctionSessions, 3);
    assert.match(issues.join('\n'), /learning/);
    setConfig({ learning: { correctionSessions: 0 } });
    for (const s of ['a', 'b', 'c', 'd']) hook(RULE, s);
    assert.equal(listFacts(root).length, 0);
  });
});

describe('through the hook', () => {
  test('the person is told in the session where it happens, and only there', () => {
    assert.equal(hook(RULE, 's-one'), null);
    assert.equal(hook(RULE, 's-two'), null);
    const out = hook(RULE, 's-three');
    const [fact] = activeFacts(root);
    assert.match(out.systemMessage, new RegExp(`${fact.id}`));
    assert.match(out.systemMessage, /Delete \.foundry\/memory\/facts\//);
    assert.match(out.hookSpecificOutput.additionalContext, /without a review/);
    assert.equal(hook(RULE, 's-four').systemMessage, undefined, 'afterwards it is recalled like any fact');
    assert.equal(listCandidates(root).length, 0);
  });
  test('the command says how far each candidate is', () => {
    hook(RULE, 's-one'); hook("That's not what I asked for.", 's-one');
    const r = spawnSync('node', [path.join(PLUGIN, 'bin', 'foundry.mjs'), 'memory', 'candidates'], { cwd: root, env: { ...process.env, FOUNDRY_PROJECT_DIR: root }, encoding: 'utf8' });
    assert.match(r.stdout, /database tests\.\s+\[said in 1 of 3 sessions\]/);
    assert.match(r.stdout, /asked for\.\s+\[reviewed only/);
  });
});
