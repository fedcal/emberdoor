import './fixtures/own-home.mjs';
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs, paths } from '../lib/emberdoor.mjs';
import { extractCorrections, listCandidates, pendingCount, recordCorrections, MAX_SENTENCE_CHARS, MAX_CANDIDATES } from '../lib/corrections.mjs';
import { redactUrlCredentials } from '../lib/secrets.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOOKS = path.join(PLUGIN, 'hooks');

let root;
before(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-corr-')); ensureDirs(root); });
after(() => fs.rmSync(root, { recursive: true, force: true }));

function run(name, input) {
  const out = execFileSync('node', [path.join(HOOKS, name)], { input: JSON.stringify({ cwd: root, ...input }), encoding: 'utf8' });
  return out.trim();
}

describe('matching rules', () => {
  const yes = [
    "No, that's wrong. Use the staging database.",
    "Don't use mocks for the database tests.",
    "That's not what I asked for.",
    'From now on, always run the linter before committing.',
    'I told you to keep the changes uncommitted.',
    'Actually, use pnpm instead of npm.',
    'Next time check the runbook first.',
    'Stop adding trailing summaries to every answer.',
    'No, non è così. Usa il database di staging.',
    'Ti avevo detto di non toccare il file di configurazione.',
    "Non è quello che intendevo.",
    "Da ora in poi usa sempre pnpm.",
    "Hai sbagliato, la porta è 5433.",
    'Non usare i mock per i test del database.',
    'Smetti di aggiungere riassunti alla fine.',
  ];
  const no = [
    'Please add a login page.',
    "Why doesn't this work?",
    "Don't you think this is too slow?",
    'The test says "no, that is wrong" when the input is empty.',
    'Can you explain what never means in Rust?',
    'I always wondered how this works.',
    'Perché non funziona?',
    'Aggiungi una pagina di login.',
    'ok',
  ];
  for (const s of yes) test(`captures: ${s}`, () => assert.equal(extractCorrections(s).length, 1, s));
  for (const s of no) test(`ignores: ${s}`, () => assert.deepEqual(extractCorrections(s), [], s));

  test('returns only the matching sentence, not its neighbours', () => {
    const r = extractCorrections('Please refactor the parser. No, that is wrong, use the old API. Then run the tests.');
    assert.deepEqual(r, ['No, that is wrong, use the old API.']);
  });
  test('ignores fenced code, quoted lines and pasted blobs', () => {
    assert.deepEqual(extractCorrections('Look:\n```\nDon\'t use mocks here.\n```\n'), []);
    assert.deepEqual(extractCorrections("> Don't use mocks here.\nok thanks"), []);
    assert.deepEqual(extractCorrections("Don't use mocks. " + 'x'.repeat(5000)), []);
  });
  const kindOnly = (s, secret) => {
    const [kept, ...more] = extractCorrections(s);
    assert.equal(more.length, 0, s); assert.match(kept, /^\[words not kept: the sentence held an? /, s);
    if (secret) assert.ok(!kept.includes(secret), s);
  };
  test('of a sentence that looks like it carries a secret only the kind is kept', () => {
    // Assembled at run time: no file of this repository holds a string a secret detector matches.
    const key = ['sk-', 'abcdefghijklmnopqrstuvwxyz', '123456'].join('');
    kindOnly(`Don't use the key ${key} again.`, key);
    kindOnly('Never commit password=hunter2 anywhere.', 'hunter2');
  });
  test('redacts the userinfo of any URL and keeps the correction (M09)', () => {
    // The URL is assembled at run time, as every credential-shaped value in this file is.
    const [s] = extractCorrections(`Don't use ${['postgres://admin:', 'hunter2', '@db.internal:5432/app'].join('')} for the tests.`);
    assert.equal(s, "Don't use postgres://[REDACTED]@db.internal:5432/app for the tests.");
    for (const url of [
      'redis://:s3cretpass@cache:6379', 'https://user:p%40ss@example.com/x', 'amqp://bot:pa@ss@mq/vhost',
      'https://ghtoken123@github.com/org/repo.git', 'ftp://u:p@files.example.com',
    ]) {
      const out = extractCorrections(`Never connect to ${url} directly.`);
      assert.equal(out.length, 1, url);
      assert.ok(!/s3cretpass|p%40ss|pa@ss|ghtoken123|u:p@/.test(out[0]), `${url} -> ${out[0]}`);
      assert.match(out[0], /\[REDACTED\]@/);
    }
  });
  test('redactUrlCredentials leaves URLs without userinfo and plain e-mail addresses alone', () => {
    const text = 'See https://example.com/a@b and mail ops@example.com, git@github.com:org/repo.';
    assert.equal(redactUrlCredentials(text), text);
  });
  test('knows the credential shapes of the write gate, and key names after an underscore (M09)', () => {
    for (const s of [
      "Don't log access_token=abcdef123456 in the output.",
      'Never print DB_PASSWORD: hunter2hunter2 to the console.',
      "Don't commit client_secret=xyz789xyz in the repo.",
      `Never paste ${['sk_', 'live_', 'abcdefghijklmnop'].join('')} here again.`,
      // Assembled at run time: no file of this repository holds a string a secret detector matches.
      `Don't use ${'xox' + 'b'}-1234567890-abcdefghij in tests.`,
      'Never share github_pat_abcdefghijklmnopqrstuvwxyz0123456789 again.',
      `Don't reuse ${['eyJ', 'hbGciOiJIUzI1NiJ9', '.', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', '.', 'abcdefghijk'].join('')} anywhere.`,
      'Remember that the password is hunter2 for staging.',
      "Don't use postgres://u:pa/ss@db/app in tests.",
    ]) kindOnly(s);
  });
  test('caps sentence length and count per prompt', () => {
    const long = "Don't " + 'very '.repeat(80) + 'bad.';
    assert.deepEqual(extractCorrections(long), []);
    const many = Array.from({ length: 8 }, (_, i) => `Don't touch file number ${i} please.`).join(' ');
    assert.equal(extractCorrections(many).length, 3);
    assert.ok(MAX_SENTENCE_CHARS <= 300);
  });
});

describe('prompt-context hook storage', () => {
  test('stores only the matched sentence, under gitignored .emberdoor/scratch/', () => {
    const secretish = 'Here is my private context about customer Alice Rossi and her invoice 4471.';
    const prompt = `${secretish} Don't use mocks for the database tests. Then summarise the invoice flow.`;
    run('prompt-context.mjs', { prompt });
    const dir = path.join(paths(root).scratch, 'corrections');
    assert.ok(fs.existsSync(dir));
    const files = fs.readdirSync(dir);
    const blob = files.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    assert.match(blob, /Don't use mocks for the database tests\./);
    assert.ok(!blob.includes('Alice'), 'neighbouring sentences must not be stored');
    assert.ok(!blob.includes('invoice'), 'neighbouring sentences must not be stored');
    assert.ok(!blob.includes(prompt), 'the whole prompt must not be stored');
    assert.equal(path.relative(paths(root).scratch, dir).startsWith('..'), false);
    const gi = fs.readFileSync(path.join(PLUGIN, '..', '..', '.gitignore'), 'utf8');
    assert.match(gi, /^\.emberdoor\/scratch\/$/m);
    assert.equal(pendingCount(root), 1);
  });
  test('an identical correction is not stored twice and the store is capped', () => {
    run('prompt-context.mjs', { prompt: "Don't use mocks for the database tests." });
    assert.equal(pendingCount(root), 1);
    for (let i = 0; i < MAX_CANDIDATES + 5; i++) run('prompt-context.mjs', { prompt: `Don't touch file number ${i} again.` });
    assert.ok(pendingCount(root) <= MAX_CANDIDATES);
    assert.ok(listCandidates(root).every((c) => c.sentence.length <= MAX_SENTENCE_CHARS));
  });
  test('the store redacts and screens again, and is ignored by its own .gitignore (M09)', () => {
    const n = recordCorrections(root, [`Don't use ${['mysql://root:', 'toor', '@localhost/db'].join('')} here.`, 'Never print token=abc123def456 again.']);
    assert.equal(n, 2, 'the redacted sentence, and the kind of what the other one held');
    const blob = fs.readFileSync(path.join(paths(root).scratch, 'corrections', 'candidates.jsonl'), 'utf8');
    assert.ok(!blob.includes('toor') && !blob.includes('abc123def456'), blob);
    assert.match(blob, /mysql:\/\/\[REDACTED\]@localhost/);
    assert.equal(fs.readFileSync(path.join(paths(root).scratch, '.gitignore'), 'utf8'), '*\n');
  });
  test('a prompt with no correction creates no new candidate', () => {
    const before = pendingCount(root);
    run('prompt-context.mjs', { prompt: 'Please add a login page to the dashboard.' });
    assert.equal(pendingCount(root), before);
  });
});

describe('session-start and precompact report pending candidates', () => {
  test('session-start reports N candidates pending', () => {
    const n = pendingCount(root);
    const out = JSON.parse(run('session-start.mjs', { start_reason: 'startup' }));
    assert.match(out.hookSpecificOutput.additionalContext, new RegExp(`${n} candidates pending`));
    assert.match(out.hookSpecificOutput.additionalContext, /memory-curator/);
  });
  test('session-start is silent about candidates when there are none', () => {
    const fresh = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-corr0-'));
    try {
      ensureDirs(fresh);
      const o = execFileSync('node', [path.join(HOOKS, 'session-start.mjs')], { input: JSON.stringify({ cwd: fresh }), encoding: 'utf8' });
      assert.doesNotMatch(o, /candidates pending/);
    } finally { fs.rmSync(fresh, { recursive: true, force: true }); }
  });
  test('precompact reports the count and routes through the curator', () => {
    const n = pendingCount(root);
    const out = run('precompact-persist.mjs', { trigger: 'auto' });
    assert.match(out, new RegExp(`${n} candidates pending`));
    assert.match(out, /memory-curator/);
  });
});

describe('no automatic memory', () => {
  const read = (rel) => fs.readFileSync(path.join(PLUGIN, rel), 'utf8');
  test('capture code never writes a fact', () => {
    for (const rel of ['lib/corrections.mjs', 'hooks/prompt-context.mjs', 'hooks/session-start.mjs', 'hooks/precompact-persist.mjs']) {
      const src = read(rel);
      assert.doesNotMatch(src, /\bwriteFact\b/, `${rel} must not call writeFact`);
      assert.doesNotMatch(src, /\bp\.facts\b|paths\([^)]*\)\.facts/, `${rel} must not touch the facts directory`);
    }
  });
  test('lib/learning.mjs is the only file outside the kernel and the MCP server that writes a fact (D72)', () => {
    const writers = ['lib', 'hooks', 'mcp', 'bin'].flatMap((d) => fs.readdirSync(path.join(PLUGIN, d), { recursive: true })
      .map((f) => `${d}/${String(f).split(path.sep).join('/')}`)).filter((f) => f.endsWith('.mjs') && /\bwriteFact\(/.test(read(f)));
    assert.deepEqual(writers.sort(), ['lib/emberdoor.mjs', 'lib/learning.mjs', 'mcp/server.mjs']);
  });
  test('every hook mention of memory_write routes through memory-curator', () => {
    for (const f of fs.readdirSync(path.join(PLUGIN, 'hooks')).filter((x) => x.endsWith('.mjs'))) {
      const lines = read(`hooks/${f}`).split('\n');
      lines.forEach((l, i) => {
        if (!/memory_write/.test(l)) return;
        const window = lines.slice(Math.max(0, i - 3), i + 4).join(' ');
        assert.match(window, /memory-curator/, `hooks/${f}:${i + 1} mentions memory_write without the curator`);
      });
    }
  });
  test('memory skill and curator keep candidates behind the curator', () => {
    assert.match(read('skills/memory/SKILL.md'), /candidates/);
    assert.match(read('agents/memory-curator.md'), /correction candidates/i);
    assert.match(read('agents/memory-curator.md'), /source/);
  });
});
