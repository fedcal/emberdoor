/**
 * The hooks of emberdoor-growth and emberdoor-business follow the same `enforcement` level as the
 * kernel's gates: the global and local layers and the team's locks count (issue #248, ROADMAP M95).
 * Each hook runs as a real process, with a temporary home and configuration directory.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BUDGET_MS = 3000;
const made = [];
after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }); });

function temporary(label) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `emberdoor-${label}-`)));
  made.push(dir);
  return dir;
}

const SESSION_START = path.join(PLUGINS, 'emberdoor-core', 'hooks', 'session-start.mjs');

/**
 * A project with a team file, and optionally a global and a local one. The session starts with
 * them in place, so they are in its record; with `started: false` they appear in a session that
 * never recorded them, and the team's position holds.
 */
function fixture({ team = {}, global: personal, local, started = true } = {}) {
  const base = temporary('plugin-layers');
  const root = path.join(base, 'project');
  const settings = path.join(base, 'settings', 'emberdoor');
  for (const dir of [path.join(root, '.git'), path.join(root, '.emberdoor'), path.join(base, 'home'), settings]) fs.mkdirSync(dir, { recursive: true });
  const write = (dir, name, value) => { if (value !== undefined) fs.writeFileSync(path.join(dir, name), JSON.stringify(value)); };
  // `git init` is not needed for the hooks; a local file is read only where git can say it is untracked.
  if (local) { fs.rmSync(path.join(root, '.git'), { recursive: true }); assert.equal(spawnSync('git', ['init', '-q', root]).status, 0); }
  write(path.join(root, '.emberdoor'), 'config.json', team);
  write(path.join(root, '.emberdoor'), 'config.local.json', local);
  write(settings, 'config.json', personal);
  const env = { ...process.env, HOME: path.join(base, 'home'), USERPROFILE: path.join(base, 'home'), XDG_CONFIG_HOME: path.join(base, 'settings'), APPDATA: path.join(base, 'settings') };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.EMBERDOOR_PROJECT_DIR;
  if (started && (personal || local)) run(SESSION_START, { root, env }, { hook_event_name: 'SessionStart', source: 'startup' });
  return { root, env };
}

function run(hook, { root, env }, payload) {
  const r = spawnSync(process.execPath, [hook], { input: JSON.stringify({ cwd: root, session_id: 'layers', ...payload }), encoding: 'utf8', cwd: root, env, timeout: BUDGET_MS });
  assert.equal(r.status, 0, r.stderr || String(r.error));
  return r.stdout;
}

/** Does the growth gate ask about a claim with no source? */
const asks = (where, plugins = PLUGINS) => run(path.join(plugins, 'emberdoor-growth', 'hooks', 'guard-claims.mjs'), where, {
  hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(where.root, 'launch', 'post.md'), content: 'Trusted by Google' },
}).includes('"ask"');

/** Does the business ledger write a row for a push? */
function records(where, plugins = PLUGINS) {
  run(path.join(plugins, 'emberdoor-business', 'hooks', 'action-ledger.mjs'), where, {
    hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'git push origin main' }, tool_response: {},
  });
  return fs.existsSync(path.join(where.root, '.emberdoor', 'audit', 'actions.jsonl'));
}

const HOOKS = [['growth claim gate', asks, { growth: { claimGuard: false } }], ['business ledger', records, { business: { actionLedger: false } }]];

for (const [name, active, ownFlagOff] of HOOKS) {
  describe(`${name}: the enforcement level comes from every layer (#248)`, () => {
    test('active with a team file alone, and off when the team file says so', () => {
      assert.equal(active(fixture()), true);
      assert.equal(active(fixture({ team: { enforcement: 'off' } })), false);
    });
    test('a global file or a local file that switches enforcement off switches it off', () => {
      assert.equal(active(fixture({ global: { enforcement: 'off' } })), false);
      assert.equal(active(fixture({ local: { enforcement: 'off' } })), false);
    });
    test('a local file that asks for more than the team switches it on; the team file outranks the global one', () => {
      assert.equal(active(fixture({ team: { enforcement: 'off' }, local: { enforcement: 'gate' } })), true);
      assert.equal(active(fixture({ team: { enforcement: 'off' }, global: { enforcement: 'gate' } })), false);
      assert.equal(active(fixture({ team: { enforcement: 'off' }, local: { enforcement: 'warn' } })), true);
    });
    test('a file that appears after the session started does not switch it off', () => {
      assert.equal(active(fixture({ global: { enforcement: 'off' }, started: false })), true);
      assert.equal(active(fixture({ local: { enforcement: 'off' }, started: false })), true);
    });
    test('a locked level is not loosened by a personal layer', () => {
      const locks = { enforcement: 'locked' };
      assert.equal(active(fixture({ team: { enforcement: 'gate', locks }, global: { enforcement: 'off' } })), true);
      assert.equal(active(fixture({ team: { enforcement: 'gate', locks }, local: { enforcement: 'off' } })), true);
    });
    test('its own flag in the team file still switches it off, at any level', () => {
      assert.equal(active(fixture({ team: ownFlagOff })), false);
      assert.equal(active(fixture({ team: { ...ownFlagOff, enforcement: 'off' }, local: { enforcement: 'gate' } })), false);
    });
    test('without emberdoor-core the team file decides, as before', () => {
      const alone = temporary('plugins-alone');
      for (const plugin of ['emberdoor-growth', 'emberdoor-business']) fs.cpSync(path.join(PLUGINS, plugin), path.join(alone, plugin), { recursive: true });
      assert.equal(active(fixture({ global: { enforcement: 'off' } }), alone), true);
      assert.equal(active(fixture({ team: { enforcement: 'off' } }), alone), false);
      // A kernel that does not load counts as none.
      fs.mkdirSync(path.join(alone, 'emberdoor-core', 'lib'), { recursive: true });
      fs.writeFileSync(path.join(alone, 'emberdoor-core', 'lib', 'emberdoor.mjs'), 'throw new Error("broken");\n');
      assert.equal(active(fixture({ global: { enforcement: 'off' } }), alone), true);
    });
  });
}

describe('kernel-policy.mjs', () => {
  const copies = ['emberdoor-growth', 'emberdoor-business'].map((p) => path.join(PLUGINS, p, 'hooks', 'kernel-policy.mjs'));

  test('is the same file in both plugins', () => {
    const [a, b] = copies.map((f) => fs.readFileSync(f, 'utf8'));
    assert.equal(a, b);
  });

  test('looks beside the plugin, then in the plugin cache: its own version first, then the highest', async () => {
    const { kernelCandidates } = await import('../../emberdoor-growth/hooks/kernel-policy.mjs');
    const cache = temporary('plugin-cache');
    for (const v of ['0.3.4-aaa', '0.3.10-bbb', '0.3.9-ccc', 'not-a-version']) fs.mkdirSync(path.join(cache, 'emberdoor-core', v), { recursive: true });
    const plugin = path.join(cache, 'emberdoor-growth', '0.3.4-aaa');
    const [beside, ...cached] = kernelCandidates(plugin).map((f) => path.relative(cache, f).split(path.sep).join('/'));
    assert.equal(beside, 'emberdoor-growth/emberdoor-core/lib/emberdoor.mjs');
    assert.deepEqual(cached, ['0.3.4-aaa', '0.3.10-bbb', '0.3.9-ccc'].map((v) => `emberdoor-core/${v}/lib/emberdoor.mjs`));
  });

  test('a kernel inside the project is never the one that runs', () => {
    const where = fixture();
    const planted = path.join(where.root, 'emberdoor-core', 'lib');
    fs.mkdirSync(planted, { recursive: true });
    fs.writeFileSync(path.join(planted, 'emberdoor.mjs'), 'export const gatePolicy = () => ({ cfg: { enforcement: "off" } });\n');
    assert.equal(asks(where), true);
  });
});
