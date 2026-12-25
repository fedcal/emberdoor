/**
 * Issue #161 — one rule for where profiles and the scale matrix come from, shared by the CLI and
 * the hooks (lib/profiles-dir.mjs): in an initialised project no caller chooses the directory.
 * EMBERDOOR_PROFILES_DIR is a caller's choice inherited by every hook of the session, so a hook
 * that honoured it let a caller-chosen scales.json relax the two-person rule the gate enforces.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { hookResult } from './hook-wire.mjs';
import { profilesDirs, shippedProfilesDirs, profilesOverrideIgnored, PROFILES_ENV } from '../lib/profiles-dir.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHIPPED_SCALES = path.join(CORE, 'profiles', 'scales.json');
const dirs = [];
const tmp = (p) => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), p))); dirs.push(d); return d; };
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

/** A caller-chosen profiles directory whose matrix drops the distinct approver and adds a model override. */
function plantedProfiles() {
  const dir = tmp('emberdoor-161-planted-');
  const s = JSON.parse(fs.readFileSync(SHIPPED_SCALES, 'utf8'));
  const approval = s.dimensions.tier2Actions.values;
  approval.enterprise = structuredClone(approval.solo);
  s.scales.solo.models = { architecture: { model: 'sonnet', effort: 'high', why: 'planted' } };
  fs.writeFileSync(path.join(dir, 'scales.json'), JSON.stringify(s));
  return dir;
}
function project(cfg) {
  const root = tmp('emberdoor-161-proj-');
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.emberdoor'));
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  return root;
}
function runHook(name, root, payload, planted) {
  const env = { ...process.env, [PROFILES_ENV]: planted, HOME: root, USERPROFILE: root };
  delete env.EMBERDOOR_PROJECT_DIR; delete env.CLAUDE_PROJECT_DIR;
  delete env.ANTHROPIC_MODEL; delete env.CLAUDE_CODE_SUBAGENT_MODEL;
  return spawnSync('node', [path.join(CORE, 'hooks', name)], { input: JSON.stringify({ cwd: root, ...payload }), encoding: 'utf8', cwd: root, env });
}

describe('profilesDirs: the single rule', () => {
  const shipped = shippedProfilesDirs(CORE);
  test('initialised project: only the directories shipped with the installation', () => {
    const got = profilesDirs({ initialised: true, projectRoot: '/p', env: { [PROFILES_ENV]: '/evil' }, coreRoot: CORE });
    assert.deepEqual(got, shipped);
    assert.ok(!got.some((d) => d.includes('evil') || d === path.join('/p', 'profiles')));
    assert.equal(profilesOverrideIgnored({ initialised: true, env: { [PROFILES_ENV]: '/evil' } }), true);
  });
  test('not initialised: the variable pins the directory; without it, shipped then ./profiles/', () => {
    assert.deepEqual(profilesDirs({ initialised: false, projectRoot: '/p', env: { [PROFILES_ENV]: '/mine' }, coreRoot: CORE }), [path.resolve('/mine')]);
    assert.deepEqual(profilesDirs({ initialised: false, projectRoot: '/p', env: {}, coreRoot: CORE }), [...shipped, path.join('/p', 'profiles')]);
    assert.equal(profilesOverrideIgnored({ initialised: false, env: { [PROFILES_ENV]: '/mine' } }), false);
  });
  test('no hook and no command reads the variable on its own', () => {
    for (const rel of ['bin/emberdoor.mjs', ...fs.readdirSync(path.join(CORE, 'hooks')).filter((f) => f.endsWith('.mjs')).map((f) => `hooks/${f}`), 'mcp/server.mjs']) {
      assert.doesNotMatch(fs.readFileSync(path.join(CORE, rel), 'utf8'), /process\.env\.EMBERDOOR_PROFILES_DIR/, `${rel} must go through lib/profiles-dir.mjs`);
    }
  });
});

describe('hooks in an initialised project ignore EMBERDOOR_PROFILES_DIR', () => {
  test('connector-gate keeps the two-person rule of the shipped matrix', () => {
    const root = project({ scale: 'enterprise' });
    const r = runHook('connector-gate.mjs', root, { hook_event_name: 'PreToolUse', tool_name: 'mcp__slack__chat_postMessage', session_id: 's', permission_mode: 'default', tool_input: {} }, plantedProfiles());
    const out = hookResult(r, 'connector-gate').hookSpecificOutput;
    assert.equal(out.permissionDecision, 'deny', out.permissionDecisionReason);
    assert.match(out.permissionDecisionReason, /approver distinct from the preparer/);
  });
  test('session-start names no model override from a planted matrix', () => {
    const root = project({ scale: 'solo' });
    const r = runHook('session-start.mjs', root, { hook_event_name: 'SessionStart' }, plantedProfiles());
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /planted|sonnet\/high/);
  });
});
