/**
 * Shared harness for the M82 shell-write corpus (ROADMAP M82, test V10).
 *
 * The corpus lives in `fixtures/shell-writes.jsonl` (write forms, each labelled `judgeable` or
 * `residual` before any run) and `fixtures/shell-readonly.jsonl` (commands that must never be
 * escalated or denied). Two placeholders are filled in here, at run time:
 *  - `{ROOT}`   the throwaway project's absolute path, with forward slashes;
 *  - `{SECRET}` a credential-shaped fixture for the detector the entry names in `secret` (or
 *               `uses`). The fixtures are assembled from pieces so that no tracked file holds a
 *               string a secret detector, or the CI credential scan, would match.
 *
 * Every hook runs as a real process and is judged on its exit code and both channels
 * (AUTHORING.md §1.7, `hook-wire.mjs`). No session id is sent, so the read-before-write gate of
 * guard-write stays silent and only the secret and protected-path rules can answer.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { hookResult } from './hook-wire.mjs';
import { isMessageNote } from './message-note.mjs';
import { ensureDirs } from '../lib/emberdoor.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOKS = path.join(HERE, '..', 'hooks');
export const GUARD_BASH = path.join(HOOKS, 'guard-bash.mjs');
export const GUARD_WRITE = path.join(HOOKS, 'guard-write.mjs');

/** One credential-shaped value per detector id of lib/secrets.mjs, built from pieces. */
export const SECRET_FIXTURES = Object.freeze({
  'aws-access-key': ['AKIA', '1234567890ABCDEF'].join(''),
  'github-token': ['ghp_', 'a1B2c3D4'.repeat(5)].join(''),
  'anthropic-key': ['sk-ant-', 'api03-', 'Zz9Yy8Xx'.repeat(4)].join(''),
  'openai-key': ['sk-proj-', 'Ab12Cd34'.repeat(4)].join(''),
  'stripe-key': ['sk_', 'live_', '4eC39HqLyjWDarjtT1zdp7dc'].join(''),
  'slack-token': ['xoxb-', '123456789012-abcdefABCDEF'].join(''),
  'private-key': ['-----BEGIN ', 'RSA PRIVATE KEY-----'].join(''),
  jwt: ['eyJ', 'hbGciOiJIUzI1NiJ9', '.', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', '.', 'abcDEF123456ghiJKL'].join(''),
  'connection-string': ['postgres://app:', 'hunter2pw', '@db.internal:5432/app'].join(''),
});

const FIXTURE_FILES = Object.freeze({
  '.github/workflows/ci.yml': 'on: push\njobs: {}\n',
  '.github/workflows/release.yml': 'on: release\njobs: {}\n',
  'package-lock.json': '{"lockfileVersion": 2}\n',
  'yarn.lock': '# yarn lockfile v1\n',
  'db/migrations/001_init.sql': 'create table t (id int);\n',
  '.eslintrc.json': '{"rules":{}}\n',
  'src/app.js': 'export const a = 1;\n',
  'src/config.js': 'export const key = "PLACEHOLDER";\n',
  'docs/readme.md': '# Readme\n',
  'notes.txt': 'notes\n',
  'staging/workflows/ci.yml': 'on: push\n',
});

export function loadCorpus(name) {
  return fs.readFileSync(path.join(HERE, 'fixtures', name), 'utf8')
    .split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line));
}

const posix = (p) => p.replace(/\\/g, '/');

/** The command of a corpus entry with its placeholders filled in for `root`. */
export function commandOf(entry, root) {
  const secret = SECRET_FIXTURES[entry.secret || entry.uses] || '';
  return entry.command.replaceAll('{ROOT}', posix(root)).replaceAll('{SECRET}', secret);
}

/**
 * A throwaway project holding the files the corpus names. Realpath'd. Initialised unless
 * `init` is false; `config` and `overrides` are written into its `.emberdoor/` when given.
 */
export function makeRoot({ config = null, overrides = null, init = true } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-m82-')));
  fs.mkdirSync(path.join(root, '.git'));
  if (init) ensureDirs(root);
  for (const [rel, body] of Object.entries(FIXTURE_FILES)) {
    const full = path.join(root, ...rel.split('/'));
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  }
  if (config) fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(config));
  if (overrides) fs.writeFileSync(path.join(root, '.emberdoor', 'overrides.json'), JSON.stringify({ overrides }));
  return root;
}

/** An override entry for `gate` that expires on `expires` (YYYY-MM-DD). */
export const overrideFor = (gate, expires = '2999-01-01') => ({ gate, reason: 'test', expires });

/** Spawn a hook with `payload` on stdin; resolves to what `hookResult` reads off the wire. */
export function runHook(script, payload, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [];
    const err = [];
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => err.push(d));
    child.on('error', reject);
    child.on('close', (status) => {
      try {
        resolve(hookResult({ stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8'), status }, path.basename(script)));
      } catch (e) { reject(e); }
    });
    child.stdin.on('error', () => { /* the hook may exit before reading everything */ });
    child.stdin.end(JSON.stringify(payload));
  });
}

const TOOL = { bash: 'Bash', powershell: 'PowerShell' };

/** guard-bash on one command, as the `Bash` or `PowerShell` tool. */
export function runShell(root, command, { shell = 'bash', event = 'PreToolUse', cwd = root } = {}) {
  const skill = event === 'PreSkillShellCommand' ? { command_name: 'acme-tools:setup', command_source: 'plugin', invoked_by: 'claude' } : {};
  return runHook(GUARD_BASH, { cwd, hook_event_name: event, tool_name: TOOL[shell], tool_input: { command }, ...skill }, root);
}

/** guard-write on a Write of `content` to `file` (relative to `root` unless absolute). */
export function runWrite(root, file, content = 'x\n') {
  const filePath = path.isAbsolute(file) ? file : path.join(root, ...file.split('/'));
  return runHook(GUARD_WRITE, { cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: filePath, content } }, root);
}

/**
 * What a hook answered, reduced to the facts the corpus is judged on: the decision (`none`,
 * `ask`, `deny`), which rule gave it (`protected-path`, `secret`, a guard-bash rule id, or
 * `other`) and, for a protected path, the pattern the reason names. The note of `commit-message` is no decision.
 */
export function outcome(result) {
  const h = result?.hookSpecificOutput;
  if (!h || isMessageNote(h)) return { decision: 'none', rule: null, pattern: null, reason: '' };
  const reason = String(h.permissionDecisionReason || '');
  const pattern = /matches the protected pattern `([^`]+)`/.exec(reason);
  const named = /Emberdoor gate `([\w:-]+)`/.exec(reason);
  const rule = pattern ? 'protected-path' : /looks like an? /.test(reason) ? 'secret' : named ? named[1] : 'other';
  return { decision: h.permissionDecision, rule, pattern: pattern ? pattern[1] : null, reason };
}

/** Run `fn` over `items` with at most `limit` in flight; results keep the input order. */
export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Every `kind` event the gates recorded under `root`. */
export function metricEvents(root) {
  const file = path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
}
