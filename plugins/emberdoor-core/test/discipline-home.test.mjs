/** Where the discipline skills live, and that the gates work without that plugin (ROADMAP M93, D60). */
import './fixtures/own-home.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeRoot } from './shell-corpus.mjs';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const json = (...p) => JSON.parse(fs.readFileSync(path.join(PLUGINS, ...p), 'utf8'));
const DISCIPLINES = ['shape-change', 'write-plan', 'test-first', 'debug-root-cause', 'request-review', 'receive-review', 'finish-branch'];
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

test('each discipline skill is in emberdoor-workflow and in no other plugin', () => {
  const plugins = fs.readdirSync(PLUGINS).filter((p) => fs.existsSync(path.join(PLUGINS, p, 'skills')));
  assert.ok(plugins.includes('emberdoor-dev') && plugins.includes('emberdoor-quality'));
  for (const skill of DISCIPLINES) {
    assert.deepEqual(plugins.filter((p) => fs.existsSync(path.join(PLUGINS, p, 'skills', skill, 'SKILL.md'))), ['emberdoor-workflow'], skill);
  }
});

test('the plugin is incubating, off by default, and holds no hook: a gate must not vanish with a plugin', () => {
  const manifest = json('emberdoor-workflow', '.claude-plugin', 'plugin.json');
  assert.equal(manifest.metadata.emberdoor.status, 'incubating');
  assert.equal(manifest.defaultEnabled, false);
  assert.equal(manifest.hooks, undefined);
  assert.equal(fs.existsSync(path.join(PLUGINS, 'emberdoor-workflow', 'hooks')), false);
});

test('the kernel alone, with no other plugin beside it, still warns, refuses and asks', () => {
  const alone = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-alone-')));
  made.push(alone);
  const core = path.join(alone, 'emberdoor-core');
  for (const part of ['hooks', 'lib', 'data', 'scripts', 'schemas', '.claude-plugin']) fs.cpSync(path.join(PLUGINS, 'emberdoor-core', part), path.join(core, part), { recursive: true });
  const root = makeRoot({ config: {} });
  made.push(root);
  fs.rmSync(path.join(root, '.git'), { recursive: true, force: true });
  const id = ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null'];
  for (const args of [['init', '-q', '-b', 'work'], ['add', '-A'], [...id, 'commit', '-q', '-m', 'a']]) assert.equal(spawnSync('git', args, { cwd: root }).status, 0, args.join(' '));
  const ask = (hook, tool_name, tool_input) => {
    const input = { session_id: 's1', cwd: root, hook_event_name: 'PreToolUse', tool_name, tool_input };
    const r = spawnSync(process.execPath, [path.join(core, 'hooks', hook)], { input: JSON.stringify(input), encoding: 'utf8', cwd: root });
    if (r.status === 2) return { permissionDecision: 'deny', why: r.stderr }; // how a hook refuses
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : {};
  };
  const lines = Array.from({ length: 80 }, (_, i) => `const a${i} = ${i};`).join('\n');
  const design = ask('guard-write.mjs', 'Write', { file_path: path.join(root, 'src', 'a.js'), content: lines });
  assert.equal(design.permissionDecision, undefined);
  assert.match(design.additionalContext, /discipline `design`/);
  const removal = ask('guard-bash.mjs', 'Bash', { command: 'git worktree remove nowhere' });
  assert.equal(removal.permissionDecision, 'deny');
  assert.match(removal.why, /`worktree-files`/);
  const drop = ask('guard-bash.mjs', 'Bash', { command: 'git branch -D old' });
  assert.equal(drop.permissionDecision, 'ask', drop.why ?? 'no question');
});
