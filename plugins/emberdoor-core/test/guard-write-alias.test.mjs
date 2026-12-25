/**
 * M08 · The protected-path gate judges where a write lands, not how it is spelled.
 *
 * A CI workflow written through a symlinked directory, or through a different-case path on a
 * case-insensitive filesystem, must still escalate. Every hook runs as a real process and is
 * judged on its raw stdout (AUTHORING.md §1.7). No session id is sent, so the read-before-write
 * gate stays silent and only the protected-path gate can ask.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { hookResult } from './hook-wire.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';

const HOOKS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks');
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

/** Deliberately not realpath'd: on macOS the temp dir sits behind /var -> /private/var. */
function initRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-gwa-'));
  fs.mkdirSync(path.join(root, '.git'));
  ensureDirs(root);
  roots.push(root);
  fs.mkdirSync(path.join(root, '.github', 'workflows'), { recursive: true });
  fs.writeFileSync(path.join(root, '.github', 'workflows', 'ci.yml'), 'on: push\n');
  return root;
}

function write(root, file) {
  const r = spawnSync(process.execPath, [path.join(HOOKS, 'guard-write.mjs')], {
    input: JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: file, content: 'on: pull_request\n' } }),
    encoding: 'utf8', cwd: root,
  });
  return hookResult(r, 'guard-write');
}
const decision = (out) => out?.hookSpecificOutput?.permissionDecision;

function trySymlink(target, link) {
  try { fs.symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir'); return true; } catch (err) {
    if (['EPERM', 'EACCES', 'ENOSYS'].includes(err.code)) return false;
    throw err;
  }
}

describe('protected paths: aliases (M08)', () => {
  test('the direct path still asks (baseline)', () => {
    const root = initRoot();
    assert.equal(decision(write(root, path.join(root, '.github', 'workflows', 'ci.yml'))), 'ask');
  });

  test('a write through a symlinked directory to a protected file asks', (t) => {
    const root = initRoot();
    if (!trySymlink(path.join(root, '.github', 'workflows'), path.join(root, 'wf'))) return t.skip('symlinks not permitted here');
    const out = write(root, path.join(root, 'wf', 'ci.yml'));
    assert.equal(decision(out), 'ask');
    assert.match(out.hookSpecificOutput.permissionDecisionReason, /resolves to `\.github\/workflows\/ci\.yml`/);
  });

  test('a new file created through a symlinked directory asks too', (t) => {
    const root = initRoot();
    if (!trySymlink(path.join(root, '.github', 'workflows'), path.join(root, 'wf'))) return t.skip('symlinks not permitted here');
    assert.equal(decision(write(root, path.join(root, 'wf', 'release.yml'))), 'ask');
  });

  test('a different-case path asks on case-insensitive platforms', (t) => {
    if (!['darwin', 'win32'].includes(process.platform)) return t.skip('case-sensitive filesystem');
    const root = initRoot();
    assert.equal(decision(write(root, path.join(root, '.GitHub', 'Workflows', 'ci.yml'))), 'ask');
    assert.equal(decision(write(root, path.join(root, 'PACKAGE-LOCK.json'))), 'ask');
  });

  test('an unprotected file stays silent', () => {
    const root = initRoot();
    assert.equal(write(root, path.join(root, 'src', 'a.ts')), null);
  });
});
