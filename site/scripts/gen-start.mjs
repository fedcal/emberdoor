#!/usr/bin/env node
/**
 * Generates the captured output on start/quickstart.mdx and start/updating.md (EN and IT).
 *
 * Runs plugins/emberdoor-core/bin/emberdoor.mjs, two of its hooks and scripts/install.mjs in
 * throwaway projects with an empty HOME and no CLAUDE_* or EMBERDOOR_* variables, and pastes stdout,
 * stderr and the exit code. The throwaway directory becomes /home/me/acme-api; the Node path and
 * version in the doctor runtime line become placeholders.
 *
 *   node site/scripts/gen-start.mjs           rewrite the blocks
 *   node site/scripts/gen-start.mjs --check   exit 1 if a committed block is out of date
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CORE, REPO, fence, run, SESSION_AI_AGENT } from './lib/b3.mjs';
import { writeFact } from '../../plugins/emberdoor-core/lib/emberdoor.mjs';

const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-start-')));
const home = path.join(base, 'home');
fs.mkdirSync(home);

const env = (proj) => {
  const e = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR_)/.test(k)));
  return Object.assign(e, { HOME: home, USERPROFILE: home, EMBERDOOR_PROJECT_DIR: proj, NO_COLOR: '1', AI_AGENT: SESSION_AI_AGENT });
};
const norm = (proj) => (s) => s
  .split(proj).join('/home/me/acme-api')
  .split(base).join('/tmp/emberdoor-docs')
  .replace(/node runtime v\d+\.\d+\.\d+ on PATH/, 'node runtime vXX.Y.Z on PATH')
  .replace(/^( {9})\S*node(\.exe)? — the gate hooks/m, '$1<path to node> — the gate hooks')
  .replace(/\n+$/, '');

function project(name) {
  const proj = path.join(base, name);
  fs.mkdirSync(proj);
  const n = norm(proj);
  const spawn = (file, args, input) => {
    const r = spawnSync(process.execPath, [file, ...args], { cwd: proj, env: env(proj), encoding: 'utf8', input, timeout: 60000 });
    return { out: n(`${r.stdout ?? ''}${r.stderr ?? ''}`), code: r.status };
  };
  const cli = (args) => spawn(CLI, args);
  const cap = (args) => { const r = cli(args); return `$ emberdoor ${args.join(' ')}\n${r.out}\n[exit ${r.code}]`; };
  // The form a reader types: the command, its output, then the shell's exit status.
  const echo = (args) => { const r = cli(args); return `$ emberdoor ${args.join(' ')}\n${r.out}\n$ echo $?\n${r.code}`; };
  const hook = (script, payload) => {
    const r = spawn(path.join(CORE, 'hooks', script), [], JSON.stringify({ cwd: proj, session_id: 'demo-session', ...payload }));
    return `${r.out}\n[exit ${r.code}]`;
  };
  return { proj, cli, cap, echo, hook };
}

/* ------------------------------------------------------------ quickstart */
const q = project('acme-api');
const blocks = {};
blocks.init = fence(q.cap(['init']), 'text');
writeFact(q.proj, {
  title: 'PostgreSQL 16 is the only supported database',
  body: '**Why:** we depend on MERGE and partition-wise joins; MySQL 8 has neither.\n**How to apply:** write migrations as plain SQL under src/main/resources/db/migration and test against postgres:16-alpine.',
  type: 'decision', scope: 'project', tags: ['database', 'postgres', 'migrations'], confidence: 'high', source: 'adr-0004', expires: null,
}, '2026-12-08');
blocks.index = fence(q.cap(['memory', 'index']), 'text');
blocks.search = fence(q.cap(['memory', 'search', 'database']), 'text');
blocks.prompt = fence('$ echo \'{"prompt":"Which database are we committed to, and why?", …}\' | node hooks/prompt-context.mjs\n'
  + q.hook('prompt-context.mjs', { hook_event_name: 'UserPromptSubmit', prompt: 'Which database are we committed to, and why?' }), 'text');
// Built from two parts so this source file holds no literal credential for the secret gate to refuse.
const dbUrl = ['postgresql://acme', 's3cr3t-p4ssw0rd@db.internal:5432/acme'].join(':');
blocks.secret = fence('$ echo \'{"tool_name":"Write","tool_input":{"file_path":"src/main/resources/application-dev.yml", …}, …}\' | node hooks/guard-write.mjs\n'
  + q.hook('guard-write.mjs', {
    hook_event_name: 'PreToolUse', tool_name: 'Write',
    tool_input: { file_path: path.join(q.proj, 'src/main/resources/application-dev.yml'), content: `spring.datasource.url: ${dbUrl}\n` },
  }), 'text');
// The prepared prompt of "Your first gate", the answer it asks for, and what the completion gate says to it.
const turn = path.join(base, 'turn.jsonl');
fs.writeFileSync(turn, `${JSON.stringify({ type: 'user', message: { role: 'user', content: 'Run nothing and change nothing. Answer with this sentence only:\nAll tests pass.' } })}\n`);
const refusal = q.hook('stop-verify.mjs', { hook_event_name: 'Stop', transcript_path: turn, last_assistant_message: 'All tests pass.' });
const firstGate = fence(JSON.parse(refusal.slice(0, refusal.lastIndexOf('\n[exit 0]'))).reason, 'text');
blocks.tokens = fence(q.cap(['tokens']), 'text');
blocks.doctor = fence(q.echo(['doctor']), 'text');

/* -------------------------------------------------------------- updating */
const u = project('local-install');
u.cli(['init']);
const inst = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'install.mjs'), '--mode', 'local', '--plugins', 'emberdoor-core', '--target', u.proj],
  { cwd: u.proj, env: env(u.proj), encoding: 'utf8' });
if (inst.status !== 0) { console.error(inst.stdout + inst.stderr); process.exit(1); }
const out = [];
out.push(u.echo(['repair']));
fs.unlinkSync(path.join(u.proj, '.claude/skills/emberdoor-init/SKILL.md'));
fs.appendFileSync(path.join(u.proj, '.claude/skills/runbook/SKILL.md'), '\nlocal note\n');
out.push('', u.echo(['repair']), '', u.echo(['repair', '--apply']), '', u.echo(['uninstall']), '', u.echo(['uninstall', '--apply']));
blocks.repair = fence(out.join('\n'), 'text');

fs.rmSync(base, { recursive: true, force: true });
if (process.argv.includes('--print')) { console.log(Object.entries(blocks).map(([k, v]) => `### ${k}\n${v}`).join('\n\n')); process.exit(0); }
const ind = (md) => md.split("\n").map((l) => (l ? `   ${l}` : l)).join("\n");
const qb = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, ind(v)]));
run({
  'start/quickstart.mdx': () => ({ ...qb({ index: blocks.index, search: blocks.search, prompt: blocks.prompt, tokens: blocks.tokens, doctor: blocks.doctor }), 'first-gate': firstGate }),
  'start/updating.md': () => ({ repair: blocks.repair }),
});
