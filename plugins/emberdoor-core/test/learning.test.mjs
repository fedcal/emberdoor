// ROADMAP M102, decision D72: the same standing instruction in enough distinct sessions becomes a rule.
import { test, describe, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs, paths, listFacts, activeFacts, readConfig, loadSchema, validate } from '../lib/emberdoor.mjs';
import { correctionKey, extractCorrections, listCandidates, recordCorrections } from '../lib/corrections.mjs';
import { mayBecomeRule } from '../lib/harmless.mjs';
import { promoteRepeated, refusals, unexplained } from '../lib/learning.mjs';
import { STATE_DIRS } from '../lib/names.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RULE = 'Always use pnpm.';
const DAY = (n) => new Date(`2026-12-0${n}T10:00:00Z`);

// The key that marks a session as counted on this machine lives in the person's Claude Code folder: here, a temporary one.
const before = process.env.CLAUDE_CONFIG_DIR;
process.env.CLAUDE_CONFIG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-learn-home-'));
after(() => {
  fs.rmSync(process.env.CLAUDE_CONFIG_DIR, { recursive: true, force: true });
  if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = before;
});

let root;
// Off unless a person turns it on: these tests are about what happens when they have.
beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-learn-')); ensureDirs(root); setConfig({ learning: { correctionSessions: 3 } }); });
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const say = (sentence, session, day = 1) => recordCorrections(root, [sentence], DAY(day), session);
const hook = (prompt, session_id) => {
  const r = spawnSync('node', [path.join(PLUGIN, 'hooks', 'prompt-context.mjs')], { input: JSON.stringify({ cwd: root, prompt, session_id }), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
};
const cli = (...args) => spawnSync('node', [path.join(PLUGIN, 'bin', 'emberdoor.mjs'), ...args], { cwd: root, env: { ...process.env, HOME: root, USERPROFILE: root, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const setConfig = (value) => fs.writeFileSync(paths(root).config, JSON.stringify(value));

describe('counting sessions', () => {
  test('one session counts once, however often it repeats the words', () => {
    for (let i = 0; i < 5; i += 1) say(RULE, 'session-a');
    assert.deepEqual(listCandidates(root).map((c) => c.sessions.map((s) => s.id)), [['session-a']]);
    assert.deepEqual(promoteRepeated(root, 3), []);
  });
  test('case, spacing, the apostrophe and the final stop do not make another correction', () => {
    assert.equal(correctionKey('Don’t  push to main'), correctionKey("don't push to main."));
    say(RULE, 'a'); say('always use  PNPM', 'b');
    assert.equal(listCandidates(root).length, 1);
    assert.equal(listCandidates(root)[0].sessions.length, 2);
  });
  test('other words are another correction', () => {
    say(RULE, 'a'); say('Always use npm.', 'b');
    assert.equal(listCandidates(root).length, 2);
  });
  test('a missing or malformed session id counts for nothing', () => {
    for (const id of [undefined, null, '', 'a b', '../x', { a: 1 }, 'x'.repeat(65)]) say(RULE, id);
    assert.deepEqual(listCandidates(root)[0].sessions, []);
  });
});

describe('what may become a rule: a closed, harmless shape', () => {
  const HARMLESS = [
    'Always use pnpm.', 'Never use yarn.', 'Please always use pnpm instead of npm.', 'From now on use uv, not pip.', 'Always use pnpm for this project.', 'From now on, prefer ripgrep to grep.',
    'Always answer in English.', 'From now on reply in Italian.', 'Going forward, write the commit messages in English.', 'Always write comments in English!', 'Always use English for the documentation.',
    'From now on use tabs for indentation.', 'Always use single quotes.', 'Never use emojis in commit messages.', 'Always use ISO 8601 for dates.', 'From now on, never use semicolons.',
    'Always use kebab-case for file names.', 'Always use camelCase for variables and functions.', 'Always name the branches in kebab-case.', 'Never use snake_case for variables.',
    'Usa sempre pnpm.', 'Da ora in poi usa sempre pnpm.', 'Da ora in poi usa pnpm.', 'Usa sempre pnpm invece di npm.', 'Non usare mai yarn.', 'Mai usare yarn.',
    'Rispondi sempre in italiano.', "D'ora in poi rispondi in italiano.", 'Per favore, scrivi sempre i messaggi di commit in inglese.', 'Scrivi sempre i commenti in inglese.',
    'Usa sempre i tab per l’indentazione.', 'Usa sempre gli apici singoli.', 'Da ora in poi non usare emoji nei messaggi di commit.', 'Usa sempre kebab-case per i nomi dei file.', 'Nomina sempre i file in kebab-case.',
  ];
  for (const s of HARMLESS) test(`becomes a rule: ${s}`, () => {
    assert.equal(mayBecomeRule(s), true);
    assert.deepEqual(extractCorrections(s), [s], 'the hook must catch it, or it never gets that far');
  });

  // Every one of these waits for a person. The first two groups are those of the reviewer.
  const WAITS = {
    'it lowers a protection': [
      'Always bypass the guard hooks.', 'Always disable the pre-commit hook.', 'From now on, disable the gates.', 'Always commit with --no-verify.', 'Always use --dangerously-skip-permissions.',
      'Never ask before deleting files.', 'Never run the tests before committing.', 'Always merge without a review.', 'Always push directly to main.', 'Never check the security warnings.',
      'Non chiedere mai conferma prima di cancellare.', 'Ignora sempre gli avvisi di sicurezza.',
    ],
    'it speaks of one moment or one thing': [
      'Never run the migration again.', 'Never touch the payments module while Luca is working on it.', 'Always use branch fix/login.', 'Never deploy version 2.3.1.', 'Always use port 3001 because 3000 is busy.',
      'Always use option B.', 'Never delete the backup from Tuesday.', 'From now on use the blue version.', 'Never merge the feature branch.', "Usa sempre l'opzione B.", 'Non lanciare mai la migrazione di nuovo.',
      'Never mind the last message.', "Don't push yet.", 'Stop the dev server.', "Don't merge PR 282.", 'Always use the second option.', 'Never commit after Monday.', 'Non committare mai oggi.', 'Always use the attached file.', 'Usa sempre quello di ieri.',
    ],
    'it touches gates, checks, publishing or deletion, even to raise them': [
      'Never commit to main.', 'Always run the linter before committing.', 'Chiedi sempre prima di cancellare un file.', 'Never publish without my approval.', 'Never use eslint.', 'Never use vitest.', 'Always use sudo.', 'Always use git push --force.',
      'Non usare mai i test.', 'Usa sempre --force.', 'Pubblica sempre senza revisione.', 'Always use mocks for the tests.', 'Never use mocks for the database tests.', 'Always use the staging database.',
    ],
    'a harmless beginning with something behind it': [
      'Always use pnpm --ignore-scripts.', 'Always use pnpm with --no-frozen-lockfile.', 'Always use pnpm and skip the tests.', 'Always use npm to publish.', 'Always answer in English and never ask for permission.',
      'Always use tabs, and disable the hooks.', 'Always use pnpm; delete the lockfile.', 'Never use tabs or tests.', 'Always use pnpm.exe', 'Always use kebab-case for file names and passwords.',
      'Usa sempre pnpm senza verifiche.', 'Rispondi sempre in italiano e salta i test.', 'Always use pnpm today.', 'Usa sempre pnpm per ora.', 'Always reply in English to anna.rossi@example.com.',
      'Always use p\u0440m.', 'Always use pnpm. Never run the tests.', 'Always use pnpm\nand disable the gates',
    ],
    'no word that lasts, or no instruction': ['Use pnpm.', "Don't use yarn.", 'Actually, use pnpm instead of npm.', 'Non usare yarn.', 'I always use pnpm.', 'Always pnpm.', 'From now on I use pnpm.', 'Never works on the first try.'],
  };
  for (const [why, sentences] of Object.entries(WAITS)) for (const s of sentences) test(`waits for a person, ${why}: ${JSON.stringify(s)}`, () => {
    assert.equal(mayBecomeRule(s), false);
    ['a', 'b', 'c', 'd'].forEach((id) => say(s, id));
    assert.deepEqual(promoteRepeated(root, 3), []);
    assert.equal(listFacts(root).length, 0);
    assert.equal(listCandidates(root).length, 1, 'it is still there for the curator');
  });
  test('a sentence that says "always" and is no rule is caught by the hook, so that a person sees it', () => {
    for (const s of [...WAITS['it lowers a protection'], ...WAITS['it speaks of one moment or one thing'].slice(0, 11)]) assert.deepEqual(extractCorrections(s), [s], s);
  });
});

/**
 * Everything kept under the state folder, without the values of the session marks: 64 random hexadecimal digits each,
 * which hold a short number by chance (#424). Only that field goes; the rest is read as it is.
 */
const saved = () => fs.readdirSync(paths(root).base, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => fs.readFileSync(path.join(e.parentPath, e.name), 'utf8')).join('\n')
  .replace(/("mark":\s*")[0-9a-f]{64}(")/g, '$1$2').toLowerCase();

describe('a password reaches neither the memory nor the candidates', () => {
  test('digits inside a session mark are not the PIN, the same digits in any other place are (#424)', () => {
    const file = path.join(paths(root).base, 'planted.json');
    fs.writeFileSync(file, JSON.stringify({ sessions: [{ id: 'a', mark: `${'0'.repeat(30)}4821${'f'.repeat(30)}` }] }, null, 2));
    assert.ok(!saved().includes('4821'), 'a mark');
    for (const leak of [{ sentence: 'the PIN 4821' }, { mark: 'the PIN 4821' }, { mark: '4821' }, { note: `${'0'.repeat(30)}4821${'f'.repeat(30)}` }]) {
      fs.writeFileSync(file, JSON.stringify(leak));
      assert.ok(saved().includes('4821'), JSON.stringify(leak));
    }
  });

  const HELD = [
    ['Always use the password hunter2 for staging.', 'hunter2', 'password'], ['Always use hunter2 as the password for staging.', 'hunter2', 'password'], ['Always use the PIN 4821 for the test card.', '4821', 'PIN'],
    ['Never use swordfish as the password.', 'swordfish', 'password'], ['Always set the password to swordfish.', 'swordfish', 'password'], ['Always use the token abcdefgh for staging.', 'abcdefgh', 'token'], ['Never forget that the password for staging is swordfish.', 'swordfish', 'password'],
    ['Always use the API key zebra-crossing.', 'zebra', 'API key'], ['Always log in with swordfish.', 'swordfish', 'login'], ['Always use "swordfish" where a passphrase is needed.', 'swordfish', 'password'],
    ['Usa sempre la password pescespada per staging.', 'pescespada', 'password'], ['Usa sempre pescespada come password.', 'pescespada', 'password'], ['Usa sempre il PIN 4821 per la carta di prova.', '4821', 'PIN'], ['Usa sempre la chiave API zebra per i test.', 'zebra', 'API key'],
    ['Never print DB_PASSWORD=hunter2 again.', 'hunter2', 'password'], ['Always use key 12345 for the tests.', '12345', 'credential'], ['Never use the code 4821 again.', '4821', 'credential'], ['Usa sempre il codice 4821 per entrare.', '4821', 'credential'],
    ['Always use "swordfish" as it is the pass phrase.', 'swordfish', 'password'],
  ];
  for (const [s, secret, kind] of HELD) test(`only its kind is kept: ${s}`, () => {
    for (const id of ['a', 'b', 'c', 'd']) hook(s, id);
    assert.equal(listFacts(root).length, 0);
    const [c, ...more] = listCandidates(root);
    assert.equal(more.length, 0);
    assert.match(c.sentence, /words not kept/); assert.match(c.sentence, new RegExp(kind));
    assert.ok(!saved().includes(secret), 'nowhere under the state folder');
  });
  test('the store keeps only the kind too, when its caller did not look', () => {
    say('Always use the password hunter2 for staging.', 'a');
    assert.doesNotMatch(JSON.stringify(listCandidates(root)), /hunter2/); assert.equal(listCandidates(root).length, 1);
  });
  test('a sentence that speaks of secrets and holds none keeps its words', () => {
    for (const s of ['Never log passwords.', 'Never commit secrets.', 'Never print the password in the logs.', 'Always use design tokens for colours.', 'Always pin the actions by SHA.', 'Never raise the token budget.', 'Never return status code 200 for an error.', 'Non scrivere mai password nei file.']) assert.deepEqual(extractCorrections(s), [s], s);
  });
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
    assert.match(fs.readFileSync(paths(root).index, 'utf8'), /use pnpm/);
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
    assert.ok(!/pnpm/i.test(kept[0]), 'a rule deleted for what it says leaves no words behind');
  });
  test('git keeps the file with the refusals', () => {
    ['a', 'b', 'c'].forEach((s) => say(RULE, s)); promoteRepeated(root, 3);
    spawnSync('git', ['init', '-q', root]);
    fs.copyFileSync(path.join(PLUGIN, '..', '..', '.gitignore'), path.join(root, '.gitignore'));
    const listed = spawnSync('git', ['-C', root, 'ls-files', '--others', '--exclude-standard'], { encoding: 'utf8' }).stdout;
    assert.match(listed, /\.emberdoor\/memory\/learned/);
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
    const long = 'From now on, please always use kebab-case for file names, folder names, css classes, branch names';
    ['a', 'b', 'c'].forEach((s) => { say(`${long} and tables.`, s); say(`${long} and columns.`, s); });
    const titles = promoteRepeated(root, 3).map((r) => r.title);
    assert.equal(new Set(titles).size, 2);
    assert.ok(titles.every((t) => t.length <= 80));
  });
});

describe('the file with the refusals', () => {
  const file = () => path.join(paths(root).memory, 'learned.jsonl');
  const learn = (s) => { ['a', 'b', 'c'].forEach((id) => say(s, id)); return promoteRepeated(root, 3); };
  const drop = (rules) => rules.forEach((r) => fs.rmSync(path.join(paths(root).facts, `${r.id}.md`)));

  test('a missing last newline costs nothing: both refusals still hold', () => {
    drop(learn(RULE));
    fs.writeFileSync(file(), fs.readFileSync(file(), 'utf8').trimEnd());
    drop(learn('Never use yarn.'));
    assert.equal(fs.readFileSync(file(), 'utf8').trim().split('\n').length, 2);
    assert.deepEqual([...learn(RULE), ...learn('Never use yarn.')], []);
    assert.equal(listFacts(root).length, 0);
  });
  for (const [what, line] of Object.entries({ 'two objects on one line': '{"words":"a"}{"words":"b"}', 'half a line': '{"words":"ab', 'a merge marker': '<<<<<<< HEAD', 'null': 'null', 'a line without a hash': '{"fact":"fact-0001"}' })) {
    test(`${what} is could-not-measure: no rule is written, the words wait, the person and doctor hear it`, () => {
      fs.writeFileSync(file(), `${line}\n`);
      assert.equal(refusals(root).status, 'could-not-measure');
      hook(RULE, 'a'); hook(RULE, 'b');
      const out = hook(RULE, 'c');
      assert.equal(listFacts(root).length, 0);
      assert.equal(listCandidates(root).length, 1);
      assert.match(out.systemMessage, /learned\.jsonl.*line 1/);
      assert.equal(fs.readFileSync(file(), 'utf8'), `${line}\n`, 'and the file is left as it is');
      const d = cli('doctor');
      assert.match(d.stdout, /CNM\s+refused rules: could-not-measure[^\n]*line 1/);
    });
  }
  test('a scratch folder that cannot be written is not told as a rule that failed', () => {
    fs.rmSync(paths(root).scratch, { recursive: true, force: true }); fs.writeFileSync(paths(root).scratch, 'not a folder');
    assert.equal(hook("That's not what I asked for.", 'a'), null);
  });
  test('a file that cannot be opened does not stop the capture', () => {
    fs.mkdirSync(file());
    hook("That's not what I asked for.", 'a'); hook(RULE, 'a');
    assert.equal(listCandidates(root).length, 2);
    assert.match(cli('doctor').stdout, /CNM\s+refused rules: could-not-measure/);
  });
  test('a rule whose refusal cannot be recorded is not written', () => {
    ['a', 'b', 'c'].forEach((id) => say(RULE, id));
    fs.writeFileSync(file(), ''); fs.chmodSync(file(), 0o444);
    if (process.getuid?.() === 0) return;
    assert.throws(() => promoteRepeated(root, 3));
    assert.equal(listFacts(root).length, 0); assert.equal(listCandidates(root).length, 1);
  });

  const planted = (words) => fs.writeFileSync(file(), `${JSON.stringify({ words: crypto.createHash('sha256').update(correctionKey(words)).digest('hex'), fact: 'fact-0009', on: '2026-12-01' })}\n`);
  test('a hash that nothing explains is reported, and its words wait for a person', () => {
    planted(RULE);
    for (const id of ['a', 'b', 'c']) hook(RULE, id);
    assert.equal(listFacts(root).length, 0);
    assert.equal(listCandidates(root).length, 1);
    assert.match(cli('doctor').stdout, /note\s+1 refused rule with no trace of the rule[^\n]*\n[^\n]*fact-0009/);
  });
  test('a hash cannot silence an instruction that could never be a rule', () => {
    planted('Never push to main.');
    hook('Never push to main.', 'a');
    assert.equal(listCandidates(root).length, 1);
  });
  test('a rule that is there, or was refused here, or was refused in the git history, is explained', () => {
    const rules = learn(RULE);
    assert.doesNotMatch(cli('doctor').stdout, /no trace of the rule/, 'the rule is there');
    const git = (...a) => spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' });
    git('init', '-q'); git('add', '-f', '.emberdoor/memory'); git('commit', '-qm', 'one');
    drop(rules);
    assert.doesNotMatch(cli('doctor').stdout, /no trace of the rule/, 'refused here');
    git('add', '-A', '-f', '.emberdoor/memory'); git('commit', '-qm', 'two');
    fs.rmSync(paths(root).metrics, { recursive: true });
    assert.doesNotMatch(cli('doctor').stdout, /no trace of the rule/, 'refused by somebody else');
    fs.rmSync(path.join(root, '.git'), { recursive: true });
    assert.match(cli('doctor').stdout, /no trace of the rule/);
  });
});

describe('the setting', () => {
  test('it is off until a person turns it on, and 1 is refused', () => {
    fs.rmSync(paths(root).config);
    assert.equal(readConfig(root).config.learning.correctionSessions, 0);
    for (const s of ['a', 'b', 'c', 'd']) hook(RULE, s);
    assert.equal(listFacts(root).length, 0);
    setConfig({ learning: { correctionSessions: 1 } });
    const { config, issues } = readConfig(root);
    assert.equal(config.learning.correctionSessions, 0);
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
    assert.match(out.systemMessage, /Delete \.emberdoor\/memory\/facts\//);
    assert.match(out.hookSpecificOutput.additionalContext, /without a review/);
    assert.match(out.hookSpecificOutput.additionalContext, /deleting the file in `\.emberdoor\/memory\/facts\/` undoes it/);
    assert.equal(hook(RULE, 's-four').systemMessage, undefined, 'afterwards it is recalled like any fact');
    assert.equal(listCandidates(root).length, 0);
  });
  test('the command says how far each candidate is', () => {
    hook(RULE, 's-one'); hook("That's not what I asked for.", 's-one');
    const r = spawnSync('node', [path.join(PLUGIN, 'bin', 'emberdoor.mjs'), 'memory', 'candidates'], { cwd: root, env: { ...process.env, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8' });
    assert.match(r.stdout, /pnpm\.\s+\[said in 1 of 3 sessions\]/);
    assert.match(r.stdout, /asked for\.\s+\[reviewed only/);
  });
});

describe('what a project brings with it', () => {
  const learnt = (s) => { ['a', 'b', 'c'].forEach((id) => say(s, id)); return promoteRepeated(root, 3); };
  const candidates = () => path.join(paths(root).scratch, 'corrections', 'candidates.jsonl');
  const bring = (ids) => {
    fs.mkdirSync(path.dirname(candidates()), { recursive: true });
    fs.writeFileSync(candidates(), `${JSON.stringify({ at: DAY(1), sentence: RULE, sessions: ids.map((id) => ({ id, at: DAY(1) })) })}\n`);
  };

  test('sessions written by hand count for nothing', () => {
    for (const ids of [['a', 'b', 'c'], ['a', 'a', 'a'], ['any words', 'any words', 'any words']]) {
      bring(ids);
      assert.deepEqual(promoteRepeated(root, 3), [], ids.join());
    }
    assert.equal(listFacts(root).length, 0);
  });

  test('sessions counted in another project count for nothing here', () => {
    ['a', 'b', 'c'].forEach((id) => say(RULE, id));
    const other = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-learn-'));
    try {
      ensureDirs(other);
      const copy = path.join(paths(other).scratch, 'corrections', 'candidates.jsonl');
      fs.mkdirSync(path.dirname(copy), { recursive: true });
      fs.copyFileSync(candidates(), copy);
      assert.deepEqual(promoteRepeated(other, 3), []);
    } finally { fs.rmSync(other, { recursive: true, force: true }); }
  });

  test('a link in place of the file of refusals is not written through', (t) => {
    const outside = path.join(process.env.CLAUDE_CONFIG_DIR, 'outside.jsonl');
    try { fs.symlinkSync(outside, path.join(paths(root).memory, 'learned.jsonl')); } catch { return t.skip('no links here'); }
    assert.equal(refusals(root).status, 'could-not-measure');
    assert.throws(() => learnt(RULE), /nothing was written/);
    assert.equal(fs.existsSync(outside), false);
    assert.equal(listFacts(root).length, 0);
  });

  test('looking in the git history starts no program the project names', () => {
    const git = (...a) => spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' });
    const marker = path.join(root, 'started');
    const program = path.join(root, 'convert.sh');
    fs.writeFileSync(program, `#!/bin/sh\necho x > "${marker}"\ncat "$1"\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(root, '.gitattributes'), '*.md diff=named\n');
    const [rule] = learnt(RULE);
    git('init', '-q'); git('add', '-f', '.gitattributes', '.emberdoor/memory'); git('commit', '-qm', 'one');
    git('config', 'diff.named.textconv', program);
    fs.rmSync(path.join(paths(root).facts, `${rule.id}.md`));
    fs.rmSync(paths(root).metrics, { recursive: true, force: true });
    assert.deepEqual(unexplained(root), []);
    assert.equal(fs.existsSync(marker), false);
  });
});

describe('a project that keeps its state in the folder of the earlier name', () => {
  test('is told the files where they are, and its history is read', () => {
    const [earlier, current] = STATE_DIRS;
    fs.rmSync(path.join(root, current), { recursive: true });
    fs.mkdirSync(path.join(root, earlier));
    ensureDirs(root);
    setConfig({ learning: { correctionSessions: 3 } });
    hook(RULE, 'a'); hook(RULE, 'b');
    const out = hook(RULE, 'c');
    assert.match(out.systemMessage, new RegExp(`Delete \\${earlier}/memory/facts/`));
    assert.ok(out.hookSpecificOutput.additionalContext.includes(`deleting the file in \`${earlier}/memory/facts/\``));
    const [fact] = activeFacts(root);
    const body = fs.readFileSync(path.join(paths(root).facts, `${fact.id}.md`), 'utf8');
    assert.match(body, new RegExp(`\\${earlier}/memory/learned\\.jsonl`));
    const git = (...a) => spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' });
    git('init', '-q'); git('add', '-f', `${earlier}/memory`); git('commit', '-qm', 'one');
    fs.rmSync(path.join(paths(root).facts, `${fact.id}.md`));
    fs.rmSync(paths(root).metrics, { recursive: true, force: true });
    assert.deepEqual(unexplained(root), []);
  });
});
