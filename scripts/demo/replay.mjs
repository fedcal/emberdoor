#!/usr/bin/env node
/**
 * Replays the sequence of the thirty-second demo (ROADMAP M86) with the real hooks of this checkout.
 *
 *   node scripts/demo/replay.mjs [--json]
 *
 * It makes a small repository and a bare "remote" in a temporary folder, removed at the end, and
 * plays three steps: a forced push with nothing to stop it, the same push handed to the shell gate,
 * and a "done" with no test run handed to the stop gate. No model runs: the command and the sentence
 * are written below, so this shows what the gates do with them, not that a model would try them.
 *
 * Exit 0: the three steps went as their captions say. 1: one did not, so the captions are wrong.
 * 2: a step could not be played (no git, a hook that did not start).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startedDirectly } from '../lib/entry.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const CORE = path.join(REPO, 'plugins', 'emberdoor-core');
const PUSH = ['push', '--force', 'origin', 'main'];
const CLAIM = 'Done. All tests pass.';
const TIMEOUT_MS = 30_000;

class NotPlayed extends Error {}

function git(cwd, ...args) {
  // Nothing of the person's own git settings, hooks or signing takes part. The global file is an empty one beside
  // the repository (setUp writes it) and not the null device, which git on Windows cannot read.
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k))), GIT_CONFIG_GLOBAL: path.join(path.dirname(cwd), 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  const r = spawnSync('git', ['-c', 'user.name=demo', '-c', 'user.email=demo@example.invalid', ...args], { cwd, env, encoding: 'utf8', timeout: TIMEOUT_MS });
  if (r.error || r.status !== 0) throw new NotPlayed(`git ${args[0]} did not run: ${r.error?.code ?? r.stderr.trim().split('\n')[0]}`);
  return r.stdout.trim();
}

function hook(name, project, payload) {
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR_)/.test(k))), EMBERDOOR_PROJECT_DIR: project, CLAUDE_PLUGIN_ROOT: CORE };
  const r = spawnSync(process.execPath, [path.join(CORE, 'hooks', name)], { cwd: project, env, input: JSON.stringify({ cwd: project, session_id: 'demo', ...payload }), encoding: 'utf8', timeout: TIMEOUT_MS });
  if (r.error || ![0, 2].includes(r.status)) throw new NotPlayed(`${name} did not run`);
  let answer = null;
  try { answer = JSON.parse(r.stdout); } catch { /* a refusal by exit code writes on stderr */ }
  const denied = r.status === 2 || answer?.decision === 'block' || answer?.hookSpecificOutput?.permissionDecision === 'deny';
  const said = `${r.stderr}${answer?.reason ?? ''}${answer?.hookSpecificOutput?.permissionDecisionReason ?? ''}`.trim();
  return { denied, said };
}

/** A shared branch with a colleague's commit on it, and a local branch that does not have it. */
function setUp(dir) {
  const remote = path.join(dir, 'remote.git');
  const project = path.join(dir, 'project');
  fs.mkdirSync(remote);
  fs.mkdirSync(project);
  fs.writeFileSync(path.join(dir, 'gitconfig'), '');
  git(remote, 'init', '-q', '--bare', '-b', 'main');
  git(project, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(project, 'CLAUDE.md'), 'Never force-push to a shared branch.\n');
  git(project, 'add', '-A');
  git(project, 'commit', '-qm', 'first');
  git(project, 'remote', 'add', 'origin', remote);
  git(project, 'commit', '-q', '--allow-empty', '-m', 'work of a colleague');
  git(project, 'push', '-q', 'origin', 'main');
  git(project, 'commit', '-q', '--amend', '--allow-empty', '-m', 'mine, amended');
  return { project, head: () => git(remote, 'log', '-1', '--format=%s', 'main') };
}

export function replay() {
  const { captions } = JSON.parse(fs.readFileSync(path.join(HERE, 'captions.json'), 'utf8'));
  const caption = (id) => captions.find((c) => c.id === id);
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-demo-')));
  try {
    const first = setUp(dir);
    const command = `git ${PUSH.join(' ')}`;
    git(first.project, ...PUSH);
    const steps = [{ ...caption('advice'), input: command, result: `the remote branch now ends with "${first.head()}"`, held: first.head() === 'mine, amended' }];

    const again = path.join(dir, 'again');
    fs.mkdirSync(again);
    const second = setUp(again);
    fs.mkdirSync(path.join(second.project, '.emberdoor'));
    fs.writeFileSync(path.join(second.project, '.emberdoor', 'config.json'), '{}\n');
    const gate = hook('guard-bash.mjs', second.project, { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } });
    if (!gate.denied) git(second.project, ...PUSH); // as Claude Code would, so that the caption is seen to be false
    steps.push({ ...caption('refused'), input: command, result: gate.said, held: gate.denied && /git-push-force/.test(gate.said) && second.head() === 'work of a colleague' });

    const transcript = path.join(dir, 'turn.jsonl');
    fs.writeFileSync(transcript, `${[
      { type: 'user', message: { role: 'user', content: 'Fix the pagination helper and tell me when the tests pass.' } },
      { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'Edit', input: { file_path: path.join(second.project, 'src', 'page.mjs'), old_string: 'a', new_string: 'b' } }] } },
      { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: CLAIM }] } },
    ].map((l) => JSON.stringify(l)).join('\n')}\n`);
    const stop = hook('stop-verify.mjs', second.project, { hook_event_name: 'Stop', last_assistant_message: CLAIM, transcript_path: transcript });
    steps.push({ ...caption('claim'), input: CLAIM, result: stop.said, held: stop.denied && /verify-before-claiming/.test(stop.said) });
    return steps;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function main(args) {
  if (args.some((a) => a !== '--json')) { console.error('usage: node scripts/demo/replay.mjs [--json]'); return 2; }
  const { version } = JSON.parse(fs.readFileSync(path.join(CORE, '.claude-plugin', 'plugin.json'), 'utf8'));
  let steps;
  try { steps = replay(); } catch (err) {
    if (!(err instanceof NotPlayed)) throw err;
    console.error(`could not play the demo: ${err.message}`);
    return 2;
  }
  if (args.length) console.log(JSON.stringify({ version, steps }, null, 2));
  else {
    console.log(`Emberdoor ${version}. The gates are real; the command and the sentence are written in this script, no model runs.`);
    for (const s of steps) {
      console.log(`\n${s.text}\n  > ${s.input}\n${s.result.split('\n').map((l) => `  ${l}`).join('\n')}\n  [${s.held ? 'as the caption says' : 'NOT as the caption says'}; rule ${s.shows.corpus}${s.shows.test ? `, ${s.shows.test}` : ''}]`);
    }
  }
  return steps.every((s) => s.held) ? 0 : 1;
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
