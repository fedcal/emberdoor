/**
 * `securityLevels` at the real hooks (ADR-0005 slice 2, ROADMAP M97): a category's level changes what its gates do,
 * leaves the other categories alone, fails strict on a mistake, and is held by the team's locks.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeRoot, overrideFor, runHook, runShell, outcome, SECRET_FIXTURES, GUARD_WRITE } from './shell-corpus.mjs';
import { gatePolicy, configIssues } from '../lib/emberdoor.mjs';
import { parseLocks, resolveLayers } from '../lib/config-layers.mjs';
import { KERNEL_KEYS } from '../lib/config-keys.mjs';
import { strictestLevels } from '../lib/level-setting.mjs';

const CONNECTOR_GATE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'connector-gate.mjs');
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
const project = (config, more = {}) => { const r = makeRoot({ config, ...more }); roots.push(r); return r; };
const shell = async (levels, command, { enforcement, overrides } = {}) => outcome(await runShell(project({ ...(enforcement && { enforcement }), securityLevels: levels }, { overrides }), command));
const write = async (config, file, content = 'x', more = {}) => {
  const root = project(config, more);
  return { root, ...outcome(await runHook(GUARD_WRITE, { cwd: root, session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(root, file), content } }, root)) };
};
const mcp = async (levels, tool, connectors) => {
  const root = project({ scale: 'solo', securityLevels: levels, ...(connectors && { connectors }) });
  return { root, ...outcome(await runHook(CONNECTOR_GATE, { cwd: root, hook_event_name: 'PreToolUse', tool_name: tool, tool_input: {} }, root)) };
};
const events = (root) => { try { return fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; } };

describe('one category at a time', () => {
  test('relaxed shell asks, and git stays as strict as it was', async () => {
    assert.equal((await shell({ shell: 'relaxed' }, 'rm -rf build')).decision, 'ask');
    assert.equal((await shell({ shell: 'relaxed' }, 'git push --force')).decision, 'deny');
  });
  test('an explicit level wins over `enforcement: warn` (R3)', async () => {
    assert.equal((await shell({ git: 'strict' }, 'git push --force', { enforcement: 'warn' })).decision, 'deny');
    assert.equal((await shell({ git: 'strict' }, 'rm -rf build', { enforcement: 'warn' })).decision, 'ask');
  });
  test('no level applies under `enforcement: off` (R2)', async () => {
    assert.equal((await shell({ shell: 'locked' }, 'rm -rf build', { enforcement: 'off' })).decision, 'none');
  });
  test('an override opens a gate up to strict, and nothing at locked (R8)', async () => {
    const overrides = [overrideFor('rm-recursive-force'), overrideFor('git-discard-work')];
    assert.equal((await shell({ shell: 'strict' }, 'rm -rf build', { overrides })).decision, 'none');
    const locked = await shell({ shell: 'locked' }, 'rm -rf build', { overrides });
    assert.equal(locked.decision, 'deny');
    assert.match(locked.reason, /security level for `shell` is `locked`, and no override opens it/);
    assert.equal((await shell({ git: 'locked' }, 'git branch -D old', { overrides })).decision, 'deny');
  });
});

describe('file writes, credentials and connectors', () => {
  test('protected paths and the switch of the hooks are denied at locked', async () => {
    const overrides = [overrideFor('protected-path')];
    assert.equal((await write({ securityLevels: { fileWrites: 'locked' } }, '.github/workflows/a.yml', 'x', { overrides })).decision, 'deny');
    assert.equal((await shell({ fileWrites: 'locked' }, 'echo x > .github/workflows/a.yml', { overrides })).decision, 'deny');
    assert.equal((await write({ securityLevels: { fileWrites: 'locked' } }, '.claude/settings.json', '{"disableAllHooks":true}')).decision, 'deny');
  });
  test('an unread file: recorded at relaxed, asked when the flag is written as true (R5), denied at locked', async () => {
    const relaxed = await write({ securityLevels: { fileWrites: 'relaxed' } }, 'src/app.js');
    assert.equal(relaxed.decision, 'none');
    assert.ok(events(relaxed.root).some((e) => e.kind === 'gate_recorded' && e.gate === 'read-before-write'));
    assert.equal((await write({ readBeforeWrite: true, securityLevels: { fileWrites: 'relaxed' } }, 'src/app.js')).decision, 'ask');
    assert.equal((await write({ readBeforeWrite: false, securityLevels: { fileWrites: 'locked' } }, 'src/app.js')).decision, 'deny');
  });
  test('a credential is denied at every level, and a level outweighs `secretScan: false` (R6)', async () => {
    const key = SECRET_FIXTURES['aws-access-key'];
    for (const secrets of ['relaxed', 'locked']) assert.equal((await write({ secretScan: false, securityLevels: { secrets } }, 'a.js', key)).decision, 'deny', secrets);
    assert.equal((await write({ secretScan: false }, 'a.js', key)).decision, 'none');
  });
  test('connectors: what cannot be undone is denied at locked, a name that only looks read-only is asked at strict', async () => {
    assert.equal((await mcp({ connectors: 'locked' }, 'mcp__acme__delete_record')).decision, 'deny');
    assert.equal((await mcp({ connectors: 'strict' }, 'mcp__acme__get_record')).decision, 'ask');
    const standard = await mcp({ connectors: 'standard' }, 'mcp__acme__get_record');
    assert.equal(standard.decision, 'none');
    assert.ok(events(standard.root).some((e) => e.kind === 'gate_recorded' && e.gate === 'connector'));
    assert.equal((await mcp({ connectors: 'standard' }, 'mcp__acme__delete_record', { gate: false })).decision, 'ask');
  });
});

describe('it fails strict and a team can hold it', () => {
  test('a team file that cannot be read: the refusal says so, and what a person does about it', async () => {
    const root = project({});
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{"securityLevels": {"git": "relaxed"');
    const r = outcome(await runShell(root, 'git branch -D old'));
    assert.equal(r.decision, 'deny');
    assert.match(r.reason, /The team's config\.json cannot be read, so the security level for `git` is `locked` until a person repairs the file\./);
  });
  test('a word that is no level, and a setting that is no object, read as locked and are reported (R9)', () => {
    const typo = project({ securityLevels: { git: 'strcit', gti: 'strict' } });
    assert.deepEqual(gatePolicy(typo).cfg.securityLevels, { git: 'locked' });
    assert.equal(configIssues(typo).length, 2);
    assert.equal(gatePolicy(project({ securityLevels: 'strict' })).cfg.securityLevels.shell, 'locked');
  });
  test('nested folders: the strictest level of each category wins, whichever of them sets it', () => {
    const cfg = (enforcement, securityLevels) => ({ enforcement, securityLevels });
    assert.deepEqual(strictestLevels([cfg('gate', { git: 'strict' }), cfg('gate', { git: 'relaxed', shell: 'relaxed' })]), { git: 'strict', shell: 'standard' });
    assert.equal(strictestLevels([cfg('gate'), cfg('warn')]), undefined);
  });
  test('a lock on a level, or on `enforcement`, is a floor for a personal level (DEC-9)', () => {
    const team = { enforcement: 'gate', securityLevels: { git: 'strict' } };
    const effective = (locks, local) => resolveLayers({ registry: KERNEL_KEYS, team, teamSets: () => true, locks: parseLocks(locks, KERNEL_KEYS).locks, local: { securityLevels: local } }).config.securityLevels;
    assert.equal(effective({ 'securityLevels.git': 'locked' }, { git: 'relaxed' }).git, 'strict');
    assert.equal(effective({ 'securityLevels.git': 'locked' }, { git: 'locked' }).git, 'locked');
    assert.equal(effective({ enforcement: { min: 'gate' } }, { shell: 'relaxed' }).shell, 'standard');
    assert.equal(effective({ enforcement: { min: 'warn' } }, { shell: 'relaxed' }).shell, 'relaxed');
    assert.equal(effective({}, { shell: 'relaxed' }).shell, 'relaxed');
  });
});
