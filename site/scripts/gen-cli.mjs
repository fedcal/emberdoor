#!/usr/bin/env node
/**
 * Generates the usage block and the captured command output of reference/cli.md (EN and IT).
 *
 * The generator runs plugins/foundry-core/bin/foundry.mjs in a throwaway project with an empty
 * HOME and no CLAUDE_* variables, and pastes stdout, stderr and the exit code. Only two things are
 * normalised: the throwaway directory becomes /home/me/project, and the Node binary path and
 * version in the doctor runtime line become placeholders, so the output does not depend on the
 * machine that regenerates it.
 *
 *   node site/scripts/gen-cli.mjs           rewrite the blocks
 *   node site/scripts/gen-cli.mjs --check   exit 1 if a committed block is out of date
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CORE, fence, run, SESSION_AI_AGENT } from './lib/b3.mjs';

const CLI = path.join(CORE, 'bin', 'foundry.mjs');
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-cli-')));
const proj = path.join(base, 'proj');
const home = path.join(base, 'home');
fs.mkdirSync(proj);
// A stack marker: an empty directory has no stack, and `foundry doctor` then exits 2 on its verify-profile line (M94).
fs.writeFileSync(path.join(proj, 'package.json'), `${JSON.stringify({ name: 'acme-api', private: true, scripts: { test: 'node --test' } }, null, 2)}\n`);
fs.mkdirSync(home);

const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|FOUNDRY_)/.test(k)));
Object.assign(env, { HOME: home, USERPROFILE: home, FOUNDRY_PROJECT_DIR: proj, NO_COLOR: '1', AI_AGENT: SESSION_AI_AGENT });

const norm = (s) => s
  .split(proj).join('/home/me/project')
  .split(base).join('/tmp/foundry-docs')
  .replace(/node runtime v\d+\.\d+\.\d+ on PATH/, 'node runtime vXX.Y.Z on PATH')
  .replace(/^( {9})\S*node(\.exe)? — the gate hooks/m, '$1<path to node> — the gate hooks');

/** Run the CLI; returns the text a reader would see: stdout, then stderr, then the exit code. */
function cli(args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: proj, env, encoding: 'utf8', timeout: 60000 });
  const out = norm(`${r.stdout ?? ''}${r.stderr ? `${r.stdout ? '' : ''}${r.stderr}` : ''}`).replace(/\n+$/, '');
  return { out, code: r.status };
}
const shown = (args) => `$ foundry ${args.join(' ')}`;
const cap = (args) => { const r = cli(args); return `${shown(args)}\n${r.out}\n[exit ${r.code}]`; };

// A valid and an invalid artifact for `validate`.
fs.mkdirSync(path.join(proj, 'tmp'));
fs.writeFileSync(path.join(proj, 'tmp', 'good.json'), JSON.stringify({
  schema: 'strike.v1', producedBy: 'context-broker.strike', agent: 'context-broker', mode: 'skip', class: 'clear', why: 'single lookup of a recorded fact',
}, null, 2));
fs.writeFileSync(path.join(proj, 'tmp', 'bad.json'), JSON.stringify({ schema: 'strike.v1', producedBy: 'x', mode: 'maybe' }, null, 2));
fs.writeFileSync(path.join(proj, 'tmp', 'broken.json'), '{');

const blocks = {};
blocks.help = fence(norm(cli(['help']).out), 'text');
blocks.init = fence([cap(['init']), '', cap(['init'])].join('\n'), 'text');
blocks.doctor = fence(cap(['doctor']), 'text');
// A fact and a runbook so memory, runbooks and prune have something to show.
fs.writeFileSync(path.join(proj, '.foundry', 'memory', 'facts', 'fact-0001.md'), [
  '---', 'id: fact-0001', 'type: decision', 'scope: project', 'title: Persistence layer uses Flyway, not Liquibase', 'confidence: high', 'source: adr-0007', 'created: 2026-08-14', '---',
  '**Why:** the team already reads plain SQL.', ''].join('\n'));
fs.writeFileSync(path.join(proj, '.foundry', 'runbooks', 'deploy-production.md'), '---\ntitle: Deploy to production\ntrigger: deploy, release to prod\n---\n\n## Steps\n\n1. Tag.\n\n## Rollback\n\nRedeploy the previous tag.\n');
blocks.memory = fence([cap(['memory', 'index']), '', cap(['memory', 'search', 'flyway']), '', cap(['memory', 'search', 'kubernetes']), '', cap(['memory', 'candidates']), '', cap(['memory', 'prune']), '', cap(['memory', 'bogus'])].join('\n'), 'text');
blocks.runbooks = fence(cap(['runbooks']), 'text');
blocks.validate = fence([cap(['validate', 'strike.v1', 'tmp/good.json']), '', cap(['validate', 'strike.v1', 'tmp/bad.json']), '', cap(['validate', 'strike.v1', 'tmp/broken.json']), '', cap(['validate', 'nope.v9', 'tmp/good.json']), '', cap(['validate', 'strike.v1'])].join('\n'), 'text');
blocks.errors = fence([cap(['frobnicate']).split('\n[exit')[0].split('\n').slice(0, 2).join('\n') + '\n…\n[exit 1]', '', cap(['usage']), '', cap(['models']), '', cap(['models', 'audit']), '', cap(['uninstall'])].join('\n'), 'text');
blocks.profile = fence(cap(['profile', 'no-such-profile']), 'text');


// `usage ingest`: an OTLP/JSON metrics line, a transcript line, a repeat, and the measured block `tokens` prints afterwards.
const dp = (type, n) => ({ attributes: [{ key: 'type', value: { stringValue: type } }, { key: 'session.id', value: { stringValue: 'sess-1' } }, { key: 'model', value: { stringValue: 'claude-sonnet-5' } }], asInt: String(n) });
fs.writeFileSync(path.join(proj, 'tmp', 'metrics.jsonl'), JSON.stringify({ resourceMetrics: [{ scopeMetrics: [{ metrics: [{ name: 'claude_code.token.usage', sum: { dataPoints: [dp('input', 1200), dp('output', 340), dp('cacheRead', 9000), dp('cacheCreation', 450)] } }] }] }] }) + '\n');
fs.writeFileSync(path.join(proj, 'tmp', 'session.jsonl'), JSON.stringify({ type: 'assistant', sessionId: 'sess-2', uuid: 'u1', message: { id: 'msg-1', model: 'claude-sonnet-5', usage: { input_tokens: 800, output_tokens: 120, cache_read_input_tokens: 4000, cache_creation_input_tokens: 0 } } }) + '\n');
blocks.usageIngest = fence([cap(['usage', 'ingest', 'tmp/metrics.jsonl', '--wave', 'w1', '--workflow', 'delivery']), '', cap(['usage', 'ingest', 'tmp/metrics.jsonl']), '', cap(['usage', 'ingest', 'tmp/session.jsonl']), '', cap(['tokens'])].join('\n').replace(/\n\n\$ foundry tokens[\s\S]*?(Measured usage)/, '\n\n$ foundry tokens\n…\n$1'), 'text');
run({ 'reference/cli.md': () => blocks });
fs.rmSync(base, { recursive: true, force: true });
