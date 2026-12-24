// ROADMAP M102, decision D72: the same standing instruction in enough distinct sessions becomes a rule.
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs, paths, listFacts, activeFacts, readConfig, loadSchema, validate } from '../lib/foundry.mjs';
import { correctionKey, extractCorrections, listCandidates, recordCorrections } from '../lib/corrections.mjs';
import { isStandingInstruction, promoteRepeated } from '../lib/learning.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RULE = 'Never use mocks for the database tests.';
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
    assert.equal(correctionKey('Don’t  push to main'), correctionKey("don't push to main."));
    say(RULE, 'a'); say('never use  mocks for the database tests', 'b');
    assert.equal(listCandidates(root).length, 1);
    assert.equal(listCandidates(root)[0].sessions.length, 2);
  });
  test('other words are another correction', () => {
    say(RULE, 'a'); say('Never use mocks for the payment tests.', 'b');
    assert.equal(listCandidates(root).length, 2);
  });
  test('a missing or malformed session id counts for nothing', () => {
    for (const id of [undefined, null, '', 'a b', '../x', { a: 1 }, 'x'.repeat(65)]) say(RULE, id);
    assert.deepEqual(listCandidates(root)[0].sessions, []);
  });
});

describe('what may become a rule', () => {
  const LASTING = [
    // Named by the reviewer of 24 December 2026: lasting, and refused until then.
    'Always use pnpm.', 'Usa sempre pnpm.', 'Please never commit to main.',
    RULE, 'Never commit to main directly.', 'From now on, always run the linter before committing.', 'From now on use tabs for indentation.',
    'From now on, stop adding summaries to every reply.', 'Going forward, write the commit messages in English.', 'Please always ask before you add a dependency.',
    'Never deploy on Friday afternoon.', 'Always run the build before pushing.', 'Always keep functions under fifty lines.', 'Never write code that nobody asked for.', 'NEVER force push to a shared branch!',
    'Da ora in poi usa sempre pnpm.', "D'ora in poi rispondi in italiano.", 'Da ora in poi non aggiungere commenti ovvi.', 'Non usare mai i mock per i test del database.', 'Mai committare su main.',
    'Per favore, non scrivere mai segreti nei file di prova.', 'Esegui sempre i test dopo ogni modifica.', 'Chiedi sempre prima di cancellare un file.',
  ];
  for (const s of LASTING) test(`becomes a rule: ${s}`, () => {
    assert.equal(isStandingInstruction(s), true);
    assert.deepEqual(extractCorrections(s), [s], 'the hook must catch it, or it never gets that far');
  });

  const OF_THE_MOMENT = [
    // Named by the reviewer: each of these had become a rule.
    'Never mind the last message.', 'Never mind, go on with the plan.', "Don't push yet.", 'Do not commit yet, I want to look first.', "Don't change anything yet.",
    "Don't start the build now.", "Don't worry about the tests.", 'Stop the dev server.', 'Stop the server and restart it.', 'Do not touch main today.', "Don't merge PR 282.",
    'Remember that the demo is tomorrow.', 'Next time we do the billing page.', 'Non fare nulla per ora.', 'Non committare ancora, aspetta.',
    // The words last, and what they speak of does not.
    'Always run the tests now.', 'Never push today.', 'Never merge PR 282.', 'Never close issue #41 without me.', 'Always use the branch from the last message.', 'Never restart the dev server.', 'Never commit until I say so.',
    'From now on wait for the job to finish.', 'From now on use this file.', 'Always check the running process first.', 'Never touch this file again.', 'Always use the port above.', 'From now on I work from home.',
    'Non toccare mai questo file.', 'Usa sempre la porta qui sopra.', 'Non committare mai oggi.', 'Esegui sempre i test adesso.', 'Non riavviare mai il server.', 'Da ora in poi aspetta il processo.', 'Usa sempre quello di ieri.', 'Non unire mai la PR 282.', 'Non usare mai il ramo per ora.',
    'Always use the second option.', 'Always use the API key I gave you.', 'Always answer the question I asked.', 'Never change the selected text.', 'Always use the attached file.',
    'Never commit after Monday.', 'Never push before 5 pm.', 'Never commit during my holiday.', 'Usa sempre la seconda opzione.', 'Usa sempre il branch attuale.', 'Usa sempre il file che ti ho mandato.', 'Non committare mai dopo lunedì.',
    'Never touch the billing module before the demo.', 'Always use the old logo for the launch.', 'Non toccare mai il modulo di fatturazione prima della demo.',
    // No lasting word: a person decides, even when the sentence sounds general.
    "Don't use mocks for the database tests.", 'Non usare i mock per i test del database.', 'Smetti di aggiungere riassunti alla fine.', 'Non fare così la prossima volta.', 'Actually, use pnpm instead of npm.',
    // "Always" and "sempre" in a remark, not in an instruction.
    'Always the same error with you.', 'Never works on the first try.', 'Funziona sempre male con te.',
    "That's not what I asked for.", 'No, that is wrong, use the old API.', "Don't do that again please.",
    'Never write to anna.rossi@example.com about it.', 'Always use mysql://[REDACTED]@localhost/db for tests.',
  ];
  for (const s of OF_THE_MOMENT) {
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
  test('it stays deleted when the scratch folder is emptied, because the memory itself keeps the refusal', () => {
    ['a', 'b', 'c'].forEach((s) => hook(RULE, s));
    const [fact] = listFacts(root);
    fs.rmSync(fact.file);
    fs.rmSync(paths(root).scratch, { recursive: true });
    ['d', 'e', 'f', 'g'].forEach((s) => assert.equal(hook(RULE, s)?.systemMessage, undefined));
    assert.equal(listFacts(root).length, 0);
    assert.equal(listCandidates(root).length, 0, 'nor is it asked again');
    const kept = fs.readdirSync(paths(root).memory, { recursive: true }).filter((f) => /learned/.test(f)).map((f) => fs.readFileSync(path.join(paths(root).memory, f), 'utf8'));
    assert.equal(kept.length, 1);
    assert.ok(!/mocks/i.test(kept[0]), 'a rule deleted for what it says leaves no words behind');
  });
  test('git keeps the file with the refusals', () => {
    ['a', 'b', 'c'].forEach((s) => say(RULE, s)); promoteRepeated(root, 3);
    spawnSync('git', ['init', '-q', root]);
    fs.copyFileSync(path.join(PLUGIN, '..', '..', '.gitignore'), path.join(root, '.gitignore'));
    const listed = spawnSync('git', ['-C', root, 'ls-files', '--others', '--exclude-standard'], { encoding: 'utf8' }).stdout;
    assert.match(listed, /\.foundry\/memory\/learned/);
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
    const long = "Never use the shared staging database when you run the integration tests of the billing module";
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
