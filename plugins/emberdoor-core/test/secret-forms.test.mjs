/**
 * The written forms that the detectors of lib/secrets.mjs know, in the write gates and in `emberdoor scan`.
 * Values are assembled at run time.
 */
import './fixtures/own-home.mjs';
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
import { findSecret, secretReason, textsOf } from '../lib/write-rules.mjs';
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

describe('a value is found in any surroundings', () => {
  test('there is a value for every detector', () => assert.deepEqual(Object.keys(VALUES).sort(), SECRETS.map((s) => s.id).sort()));
  for (const { id } of SECRETS) {
    test(id, () => {
      for (const before of [...ESCAPES, ...PLAIN]) for (const text of ['', 'x ']) assert.equal(idOf(`${text}${before}${VALUES[id]}`), id, JSON.stringify(before));
      // JSON.stringify writes the tab and the line end as two characters each.
      for (const before of ['\t', '\n', '\r\n', '\b', '\f', '\u0001']) assert.equal(idOf(JSON.stringify({ a: before + VALUES[id] })), id);
    });
  }
  test('after a letter, where the first characters end no word', () => {
    for (const { id } of SECRETS.filter((s) => !['anthropic-key', 'openai-key', 'stripe-key'].includes(s.id))) {
      for (const before of ['a', 'Z', 'token']) assert.equal(idOf(before + VALUES[id]), id, before);
    }
  });
  test('before any other text', () => {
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
  test('after a blank, and by the shorter name', () => {
    for (const text of [`ENV ${NAME.toUpperCase()} ${KEY}`, `aws configure set ${NAME} ${KEY}`, `aws configure set ${NAME} "${KEY}" --profile x`, `--secret-access-key ${KEY}`, `if key == ${NAME} == "${KEY}"`,
      `secret_key = "${KEY}"`, `secret-key: ${KEY}`, `aws.secretKey=${KEY}`, JSON.stringify({ secretKey: KEY })]) {
      assert.equal(idOf(text), 'aws-secret-key', text.replaceAll(KEY, '<KEY>'));
      assert.deepEqual(scanned(text), ['aws-secret-key']);
    }
  });
  test('a commit, a path or a long name beside it is not a key', () => {
    const commit = '0123456789abcdef'.repeat(3).slice(0, 40);
    const path40 = 'src/components/PaymentMethodSelector/ind';
    assert.equal(path40.length, 40);
    for (const name of names) {
      const texts = [{ key: name, commit }, { list: ['a', name], commit }, { list: ['a', name], file: path40 }, [name, commit], [name, path40], { name, value: path40 }, { name, value: `${path40}/more/of/it` }, { [name]: { file: path40 } }, { [name]: 'x'.repeat(40) }, { name, digest: commit + commit.slice(0, 24) }]
        .flatMap((d) => [JSON.stringify(d), JSON.stringify(d, null, 2), textsOf([d])]);
      for (const text of [...texts, `const { ${name}, temporaryCredentialsProviderFactoryRegistry } = c;`, `- name: ${name}\n  value: ${path40}`, `COPY ${name} ${path40}`, `${name} ${commit}`]) {
        // The plain pair is refused whatever its value is.
        if (/\baws_secret_access_key\s*[:=]\s*["']?[A-Za-z0-9/+=]{40,}/i.test(text)) continue;
        assert.equal(idOf(text), null, text);
      }
    }
    // What a key needs must be in the value, not in the text after it.
    for (const next of ['\\nB7', '" B7x', '\nB7x', '-B7']) assert.equal(idOf(`"${names[2]}": "${commit}${next}`), null, next);
    for (const text of ['secretAccessKey: getRequiredEnvironmentVariableOrThrowError("X")', `secret_key = "${commit}"`, `secretKey: ${path40}`]) assert.equal(idOf(text), null, text);
  });
  test('the plain pair is refused whatever its value is', () => {
    for (const v of [KEY, 'a'.repeat(40), 'A'.repeat(64), '/'.repeat(40), '0123456789'.repeat(5), `${KEY}=`, `==${KEY}`]) {
      for (const text of [`${NAME}=${v}`, `${NAME} : "${v}`, `x ${NAME.toUpperCase()}\n=\n'${v}'`]) assert.equal(idOf(text), 'aws-secret-key', text);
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
  const words = ['task-admin-dashboard-settings-page', `risk-${'ant'}-colony-optimisation-algorithm`, 'disk-proj-allocation-table-of-contents', 'benchmark_test_configuration1234567', 'network_live_configuration1234567',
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
  test('a digest does not depend on a value that is beside its name in another field', () => {
    for (const d of [{ name: NAME, value: KEY }, [NAME, KEY], { [NAME]: { current: KEY } }]) assert.equal(maskSecrets(JSON.stringify(d)).includes(KEY), false);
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

describe('a placeholder in the place of a database password (#314)', () => {
  const url = (password, { user = 'app', rest = '@db.example.com:5432/shop' } = {}) => ['postgres', `//${user}:${password}${rest}`].join(':');
  const PLACEHOLDERS = ['REDACTED', '[REDACTED]', '<REDACTED>', '<password>', '<your-password>', '<DB_PASSWORD>', '${PASS}', '${DB_PASSWORD}', '$PGPASSWORD', '$DB_PASS', '$API_TOKEN'];
  test('passes when it is the whole password', () => {
    for (const p of PLACEHOLDERS) {
      for (const text of [url(p), `DATABASE_URL="${url(p)}"`, `see ${url(p, { rest: '@localhost' })}`, JSON.stringify({ url: url(p) }), url(p).replaceAll('/', '\\/')]) {
        assert.equal(idOf(text), null, text);
        assert.deepEqual(scanned(text), [], `scan: ${text}`);
      }
    }
  });
  test('a password that only contains one is still refused', () => {
    const real = ['Tr0ub4dor', 'x9'].join('&');
    for (const p of [...PLACEHOLDERS.flatMap((h) => [`${h}${real}`, `${real}${h}`, `${h}@${real}`, `${h}${h}`]), '$ecret123', '$ecret', '$HOME1', '${PASS', '<pass9word>', '<>', '${}', 'redacted-1', '${PASS}1']) {
      assert.equal(idOf(url(p)), 'connection-string', p);
    }
  });
  test('a real one beside a placeholder is found, and so is one in the place of the user name', () => {
    const real = VALUES['connection-string'];
    for (const p of PLACEHOLDERS) for (const text of [`${url(p)}\n${real}`, `${real} ${url(p)}`, `${url(p)},${real}`]) assert.equal(idOf(text), 'connection-string', text);
    assert.equal(idOf(url('REDACTED', { rest: `@${'x'.repeat(5000)}@db` })), 'connection-string');
    assert.equal(idOf(url('hunter2hunter2', { user: 'REDACTED' })), 'connection-string');
  });
  test('the example that the refusal gives passes', () => {
    const shown = /such as `([^`]+)`/.exec(secretReason(SECRETS.find((s) => s.id === 'connection-string')))?.[1];
    assert.match(shown ?? '', /^postgres:/);
    assert.equal(idOf(shown), null);
    assert.doesNotMatch(secretReason(SECRETS.find((s) => s.id === 'aws-access-key')), /postgres/);
  });
});
