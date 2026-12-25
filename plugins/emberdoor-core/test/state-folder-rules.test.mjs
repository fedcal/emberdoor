/**
 * One state folder per project (lib/state-folder-rules.mjs). The instructions this release ships
 * name one folder; a project that works under an earlier name keeps its own. An agent that follows
 * the instructions to the letter must not create a second folder beside it, with a file tool or
 * with a shell command.
 *
 * No name of the product is spelled here: the folders come from STATE_DIRS.
 */
import './fixtures/own-home.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { STATE_DIRS } from '../lib/names.mjs';
import { currentProduct } from '../lib/plugins.mjs';
import { folderNote, secondFolder } from '../lib/state-folder-rules.mjs';

const HOOKS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks');
const PAIRS = [[STATE_DIRS[0], STATE_DIRS[1]], [STATE_DIRS[1], STATE_DIRS[0]]];
const SHIPPED = `.${currentProduct()}`;
const EARLIER = STATE_DIRS.find((n) => n !== SHIPPED);

const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

function project(...folders) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'state-rules-')));
  made.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  for (const f of folders) fs.mkdirSync(path.join(root, f));
  return root;
}

function hook(file, root, payload) {
  const env = { ...process.env, HOME: root, USERPROFILE: root };
  for (const k of Object.keys(env)) if (/_PROJECT_DIR$|_PROFILES_DIR$/.test(k)) delete env[k];
  const input = JSON.stringify({ session_id: 'one-folder', cwd: root, ...payload });
  return spawnSync(process.execPath, [path.join(HOOKS, file)], { cwd: root, env, encoding: 'utf8', input });
}

/** A deny is exit 2 with its reason on stderr; anything else a hook says is JSON on stdout. */
const decision = (r) => (r.status === 2 ? { permissionDecision: 'deny', permissionDecisionReason: r.stderr }
  : r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null);
const write = (root, file) => decision(hook('guard-write.mjs', root, {
  hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: file, content: 'x' },
}));
const shell = (root, command) => decision(hook('guard-bash.mjs', root, {
  hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command },
}));

test('a file write that would create a second state folder is refused and names the folder to use', () => {
  for (const [own, other] of PAIRS) {
    const root = project(own);
    for (const file of [path.join(root, other, 'runbooks', 'x.md'), `${other}/scratch/s/notes.md`, path.join(root, other, 'config.json')]) {
      const out = write(root, file);
      assert.equal(out?.permissionDecision, 'deny', file);
      assert.ok(out.permissionDecisionReason.includes(`${own}/`), 'it names the folder of this project');
    }
    assert.equal(write(root, path.join(root, own, 'runbooks', 'x.md')), null, 'its own folder is free');
  }
});

test('the folder and its settings cannot be moved away, hidden or replaced from a shell, under any name', () => {
  for (const dir of STATE_DIRS) {
    const root = project(dir);
    fs.writeFileSync(path.join(root, dir, 'config.json'), '{}');
    for (const command of [
      `git mv ${dir} kept`, `git mv ${dir}/config.json a.json`, `chmod 000 ${dir}/config.json`, `chmod -R a-r ${dir}`,
      `tar cf a.tar --remove-files ${dir}`, `trash ${dir}`, `git stash push -- ${dir}`, `gmv ${dir} kept`, `grm -r ${dir}`,
      `rename s/a/b/ ${dir}`, `jq . a | sponge ${dir}/config.json`, `vim -c wq ${dir}/config.json`,
      `git update-index --assume-unchanged ${dir}/config.json`,
    ]) assert.equal(shell(root, command)?.permissionDecision, 'deny', command);
  }
});

test('with two folders, the stricter one cannot be moved away either', () => {
  for (const [strict, loose] of PAIRS) {
    const root = project(strict, loose);
    fs.writeFileSync(path.join(root, strict, 'config.json'), '{"enforcement":"gate"}');
    fs.writeFileSync(path.join(root, loose, 'config.json'), '{"enforcement":"off"}');
    for (const command of [`git mv ${strict} kept`, `chmod 000 ${strict}`]) assert.equal(shell(root, command)?.permissionDecision, 'deny', command);
  }
});

test('a settings file is known under every spelling a volume opens it by, in the folder under any name', () => {
  const spelled = ['override\u017f.json', 'approval\u017f.json', 'config.j\u017fon', 'con\ufb01g.json'];
  for (const dir of STATE_DIRS) {
    const root = project(dir);
    for (const name of spelled) {
      assert.equal(write(root, path.join(root, dir, name))?.permissionDecision, 'ask', `${dir}/${name}`);
      assert.equal(shell(root, `cp a.json ${dir}/${name}`)?.permissionDecision, 'deny', `${dir}/${name}`);
    }
  }
});

test('a shell command that would create a second state folder is refused too', () => {
  for (const [own, other] of PAIRS) {
    const root = project(own);
    for (const command of [
      `mkdir -p ${other}/scratch/s`, `echo x > ${other}/notes.md`, `echo x >> "${root}/${other}/runbooks/x.md"`,
      `cp a.md ${other}/a.md`, `cp -r ${own} ${other}`, `ls && tee ${other}/log.txt < a.md`,
    ]) {
      const out = shell(root, command);
      assert.equal(out?.permissionDecision, 'deny', command);
      assert.ok(out.permissionDecisionReason.includes(`${own}/`), command);
    }
    for (const command of [`mkdir -p ${own}/scratch/s`, `echo x > ${own}/scratch/notes.md`, `ls ${other}`, `git log -- ${other}/notes.md`]) {
      assert.equal(shell(root, command), null, command);
    }
    fs.mkdirSync(path.join(root, other));
    assert.equal(shell(root, `mkdir -p ${other}/scratch/s`), null, 'both exist already');
  }
});

test('the refusal looks at the level the folder would be created in, and only while it is missing', () => {
  for (const [own, other] of PAIRS) {
    const root = project(own);
    fs.mkdirSync(path.join(root, 'package'));
    assert.equal(secondFolder(path.join(root, 'package', other, 'x.md')), null, 'another level without a folder of its own');
    assert.equal(secondFolder(path.join(root, 'docs', 'x.md')), null);
    assert.deepEqual(secondFolder(path.join(root, other, 'x.md')), { own, other });
    assert.deepEqual(secondFolder(path.join(root, other)), { own, other }, 'the folder itself');
    fs.mkdirSync(path.join(root, other));
    assert.equal(secondFolder(path.join(root, other, 'x.md')), null, 'both exist already: the other rules decide');
    assert.equal(secondFolder(path.join(project(), other, 'x.md')), null, 'the first folder of a project');
  }
});

test('a session and a subagent are told the folder when it is not the one the instructions name', () => {
  const [earlier, shipped] = [project(EARLIER), project(SHIPPED)];
  assert.ok(folderNote(earlier).includes(`${EARLIER}/`));
  assert.equal(folderNote(shipped), null);
  assert.equal(folderNote(project()), null);
  for (const [file, event] of [['session-start.mjs', 'SessionStart'], ['lateral-inject.mjs', 'SubagentStart']]) {
    const payload = { hook_event_name: event, agent_type: 'nobody', source: 'startup' };
    const said = (root) => decision(hook(file, root, payload))?.additionalContext ?? '';
    assert.ok(said(earlier).includes(folderNote(earlier)), `${event} says it`);
    assert.ok(!said(shipped).includes('keeps its state in'), `${event} is silent otherwise`);
  }
});
