/**
 * What may stand around a value that the detectors of lib/secrets.mjs know: the write gates and `emberdoor scan` read the
 * text of a file, where a tab can be two characters and a name is in quotes. Values are assembled at run time.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import { scanSecrets } from '../lib/scan/secrets-scan.mjs';
import { maskSecrets, redact } from '../lib/scan/safe-text.mjs';
import { DOCUMENTED_EXAMPLES, SECRETS, secretMatches } from '../lib/secrets.mjs';
import { findSecret, textsOf } from '../lib/write-rules.mjs';
import { hookResult } from './hook-wire.mjs';
import { GUARD_BASH, GUARD_WRITE, SECRET_FIXTURES } from './shell-corpus.mjs';

const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

const KEY = 'aB3/dE5+gH7jK9mN'.repeat(3).slice(0, 40);
const NAME = ['aws_secret', 'access_key'].join('_');
const VALUES = { ...SECRET_FIXTURES, 'aws-secret-key': `${NAME}=${KEY}` };
const idOf = (text) => findSecret(text)?.id ?? null;
/** The detectors that `scan` reports for a file with this text. */
function scanned(text) {
  const found = [];
  scanSecrets({ add: (_rule, _at, f) => found.push(f.key.split('#')[0]) }, text, 'a.txt');
  return found;
}

/** What a file can hold right before a value: written escapes of the usual languages, and plain characters. */
const ESCAPES = ['\\t', '\\n', '\\r', '\\f', '\\b', '\\v', '\\a', '\\e', '\\0', '\\\\n', '\\x09', '\\x0a', '\\x0A', '\\u0009', '\\u000a', '\\u000A', '\\u{a}', '\\U0000000a', '\\011',
  '%0A', '%0a', '%20', '=0A', '\\x1b[0m', '\\u001b[31m', '^[[1;32m', '^J', '&#10;', '&quot;', '\\"', "\\'", '\\/'];
const PLAIN = ['', ' ', '\t', '\n', '"', "'", '`', '=', ':', '/', '-', '.', ',', '(', '[', '{', '<', '>', '|', '@', '#', '$', '7', '_', 'KEY_', 'é', '\u200b', '\u0000'];

describe('what stands before a value does not hide it', () => {
  test('there is a value for every detector', () => assert.deepEqual(Object.keys(VALUES).sort(), SECRETS.map((s) => s.id).sort()));
  for (const { id } of SECRETS) {
    test(id, () => {
      for (const before of [...ESCAPES, ...PLAIN]) for (const text of ['', 'x ']) assert.equal(idOf(`${text}${before}${VALUES[id]}`), id, JSON.stringify(before));
      // JSON.stringify writes the tab and the line end as two characters each.
      for (const before of ['\t', '\n', '\r\n', '\b', '\f', '\u0001']) assert.equal(idOf(JSON.stringify({ a: before + VALUES[id] })), id);
    });
  }
  test('a letter hides none of those whose first characters end no word', () => {
    for (const { id } of SECRETS.filter((s) => !['anthropic-key', 'openai-key', 'stripe-key'].includes(s.id))) {
      for (const before of ['a', 'Z', 'token']) assert.equal(idOf(before + VALUES[id]), id, before);
    }
  });
  test('what stands after it does not either', () => {
    for (const { id } of SECRETS) for (const next of ['', '_', '_x', '\\n', '\\t', '%0A', '"', "'", '-', '.', ' ', 'é']) assert.equal(idOf(`${VALUES[id]}${next}`), id, JSON.stringify(next));
  });
});

describe('a secret key beside its name', () => {
  const names = [NAME, NAME.toUpperCase(), 'SecretAccessKey', 'secretAccessKey', 'aws_secretAccessKey', NAME.replaceAll('_', '-'), `TF_VAR_${NAME}`];
  test('in the ways that JSON, YAML and the usual languages write a pair', () => {
    for (const name of names) {
      const forms = [`${name}=${KEY}`, `${name} = "${KEY}"`, `${name}: ${KEY}`, `"${name}": "${KEY}"`, `"${name}":"${KEY}"`, `'${name}' : '${KEY}'`, `"${name}" => "${KEY}"`, `:${name} => '${KEY}'`,
        `${name} := "${KEY}"`, `env["${name}"] = "${KEY}"`, `${name}=\`${KEY}\``, JSON.stringify({ [name]: KEY }, null, 2), JSON.stringify(JSON.stringify({ [name]: KEY })),
        JSON.stringify(JSON.stringify(JSON.stringify({ [name]: KEY }))), JSON.stringify({ [name]: `\t${KEY}` }), JSON.stringify({ [name]: KEY }).replaceAll('/', '\\/')];
      for (const text of forms) assert.equal(idOf(text), 'aws-secret-key', text.replaceAll(KEY, '<KEY>'));
    }
  });
  test('in two fields, two places of a list, or one level down', () => {
    for (const name of names) {
      const data = [{ name, value: KEY }, { key: name, value: KEY }, [name, KEY], { [name]: [KEY] }, { [name]: { current: KEY } }, { env: [{ name: 'A', value: 'b' }, { name, value: KEY }] }];
      const texts = [...data.flatMap((d) => [JSON.stringify(d), JSON.stringify(d, null, 2), JSON.stringify(JSON.stringify(d, null, 2))]),
        `- name: ${name}\n  value: ${KEY}`, `- name: "${name}"\r\n  value: "${KEY}"`, `name = "${name}"\nvalue = "${KEY}"`, `${name}:\n  - ${KEY}`, `<${name}>${KEY}</${name}>`];
      for (const text of texts) {
        assert.equal(idOf(text), 'aws-secret-key', text.replaceAll(KEY, '<KEY>'));
        assert.deepEqual(scanned(text), ['aws-secret-key'], `scan: ${text.replaceAll(KEY, '<KEY>')}`);
      }
      for (const d of data) assert.equal(idOf(textsOf(d)), 'aws-secret-key');
    }
  });
  test('a database URL whose slashes JSON wrote with a backslash', () => {
    assert.equal(idOf(JSON.stringify({ url: VALUES['connection-string'] }).replaceAll('/', '\\/')), 'connection-string');
  });
  test('a name that only refers to a key, or has none, is not one', () => {
    for (const text of [`"${NAME}": "\${AWS_KEY}"`, `${NAME}: process.env.AWS_SECRET_ACCESS_KEY`, `"${NAME}": "REDACTED"`, `"SecretAccessKey": { "type": "string", "description": "the secret" }`,
      `the ${NAME} and the other settings`, JSON.stringify([NAME, 'aws_session_token', 'aws_default_region', 'a-name-that-is-longer-than-forty-characters']), JSON.stringify({ name: NAME, valueFrom: { secretKeyRef: { name: 'production-credentials-of-the-payments-service', key: 'k' } } }),
      JSON.stringify({ name: NAME, required: true, description: 'x'.repeat(8) }, null, 2), `${NAME}\n${'='.repeat(20)}`, `"${NAME}": "${DOCUMENTED_EXAMPLES[1]}"`]) assert.equal(idOf(text), null, text);
  });
});

test('ordinary words that end like the start of a key are not one', () => {
  const words = ['task-admin-dashboard-settings-page', 'risk-ant-colony-optimisation-algorithm', 'disk-proj-allocation-table-of-contents', 'benchmark_test_configuration1234567', 'network_live_configuration1234567',
    `task-${'0123456789abcdef'.repeat(2)}`, `disk-${'0123456789abcdef'.repeat(2)}`, 'https://example.test/desk-admin-tools-for-large-teams', 'C:\\Users\\ada\\desk-admin-tools-for-large-teams', 'Task-svcacct-migration-of-old-accounts'];
  for (const text of words) assert.equal(idOf(text), null, text);
});

describe('through the gates and the scan', () => {
  const answerOf = (run) => {
    const out = hookResult(run)?.hookSpecificOutput;
    return { decision: out?.permissionDecision ?? null, reason: out?.permissionDecisionReason ?? '' };
  };
  const root = () => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-secret-forms-')));
    made.push(dir);
    fs.mkdirSync(path.join(dir, '.git'));
    ensureDirs(dir);
    return dir;
  };
  const judge = (hook, dir, tool_name, tool_input) => answerOf(spawnSync(process.execPath, [hook], {
    cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name, tool_input, cwd: dir }),
  }));
  const texts = [JSON.stringify({ a: `\t${VALUES['github-token']}` }), JSON.stringify({ a: `x\n${VALUES['anthropic-key']}` }), JSON.stringify({ [NAME]: KEY })];

  test('a file written with the tool, and one written by a command', () => {
    const dir = root();
    for (const text of texts) {
      for (const answer of [judge(GUARD_WRITE, dir, 'Write', { file_path: path.join(dir, 'a.json'), content: text }), judge(GUARD_BASH, dir, 'Bash', { command: `cat > a.json <<'EOF'\n${text}\nEOF` })]) {
        assert.equal(answer.decision, 'deny', text.length);
        assert.match(answer.reason, /looks like/);
        assert.equal([KEY, VALUES['github-token'], VALUES['anthropic-key']].some((v) => answer.reason.includes(v)), false);
      }
    }
    assert.notEqual(judge(GUARD_WRITE, dir, 'Write', { file_path: path.join(dir, 'a.json'), content: '{"a": "\\tordinary"}' }).decision, 'deny');
  });
  test('the scan reports the same texts, and does not repeat them', () => {
    assert.deepEqual(texts.map(scanned), [['github-token'], ['anthropic-key'], ['aws-secret-key']]);
    for (const text of texts) for (const out of [redact(text), maskSecrets(text)]) assert.equal([KEY, VALUES['github-token'], VALUES['anthropic-key']].some((v) => out.includes(v)), false);
  });
});

test('the cost grows with the text and no faster, whatever fills it', () => {
  const units = ['sk-', 'ask-', '\\task-', 'sk-ant-', 'sk-proj-a', 'sk_live_', 'ghp_', 'github_pat_', 'xoxb-', 'AKIA', 'eyJaaaaaaaaaa.', 'eyJ', `${NAME}`, `${NAME}"`, `${NAME}=`, `${NAME}=\\`, `${NAME}"\\\\\\\\ :`, `${NAME}=\\/`, `${NAME},`, '\\n', '\\\\\\n', '{', '{ ', ' [', 'value', '"value":', 'a:', '\\"',
    'postgres:', 'postgres://a', 'postgres:\\/\\/a:', '\\', ' ', '"', '\\u0000', '%0', '[0;', '-----BEGIN ', 'a'];
  const cost = (text) => Math.min(...[1, 2, 3].map(() => { const t = performance.now(); for (const s of SECRETS) secretMatches(s, text); return performance.now() - t; }));
  const fill = (unit, n) => unit.repeat(Math.ceil(n / unit.length)).slice(0, n);
  for (const unit of units) {
    for (const wrap of [(s) => s, (s) => `${NAME}${s}`, (s) => `${NAME}=${s}`]) {
      const [small, large] = [64, 256].map((k) => cost(wrap(fill(unit, k * 1024))));
      assert.ok(large < Math.max(400, small * 12), `${JSON.stringify(unit)}: ${small.toFixed(1)} ms, then ${large.toFixed(1)} ms for four times the text`);
    }
  }
});
