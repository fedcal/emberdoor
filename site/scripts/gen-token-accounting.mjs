#!/usr/bin/env node
/**
 * Generates the captured ingest run of reference/token-accounting.md (EN and IT): a synthetic
 * two-reply transcript is ingested twice into a throwaway project and the measured section of
 * `emberdoor tokens` is pasted. The fixture's counts are invented; the output is what the CLI
 * prints for them.
 *
 *   node site/scripts/gen-token-accounting.mjs           rewrite the blocks
 *   node site/scripts/gen-token-accounting.mjs --check   exit 1 if a committed block is out of date
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CORE, fence, run } from './lib/b3.mjs';

const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-tok-')));
const proj = path.join(base, 'proj');
const home = path.join(base, 'home');
fs.mkdirSync(proj);
fs.mkdirSync(home);
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR_)/.test(k)));
Object.assign(env, { HOME: home, USERPROFILE: home, EMBERDOOR_PROJECT_DIR: proj });

const cli = (args) => {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: proj, env, encoding: 'utf8', timeout: 60000 });
  return { out: `${r.stdout}${r.stderr}`.split(proj).join('/home/me/project').replace(/\n+$/, ''), code: r.status };
};
const line = (o) => JSON.stringify(o);
const transcript = [
  line({ type: 'assistant', sessionId: 's1', uuid: 'u1', message: { id: 'msg_1', model: 'claude-sonnet-4-6', usage: { input_tokens: 1200, output_tokens: 300, cache_read_input_tokens: 8000, cache_creation_input_tokens: 500 } } }),
  line({ type: 'assistant', sessionId: 's1', uuid: 'u2', message: { id: 'msg_2', model: 'claude-sonnet-4-6', usage: { input_tokens: 400, output_tokens: 150, cache_read_input_tokens: 9000, cache_creation_input_tokens: 0 } } }),
].join('\n') + '\n';

cli(['init']);
fs.writeFileSync(path.join(proj, 'session.jsonl'), transcript);
const first = cli(['usage', 'ingest', 'session.jsonl', '--wave', 'audit-2026-12']);
const second = cli(['usage', 'ingest', 'session.jsonl', '--wave', 'audit-2026-12']);
const missing = cli(['usage', 'ingest']);
const tokens = cli(['tokens']).out;
const measured = tokens.slice(tokens.indexOf('Measured usage'));

const ingest = fence([
  '$ emberdoor usage ingest session.jsonl --wave audit-2026-12', `${first.out}  [exit ${first.code}]`, '',
  '$ emberdoor usage ingest session.jsonl --wave audit-2026-12', `${second.out}  [exit ${second.code}]`, '',
  '$ emberdoor usage ingest', `${missing.out}  [exit ${missing.code}]`,
].join('\n'), 'text');
const out = fence(`$ emberdoor tokens   (measured section only)\n${measured}`, 'text');

run({ 'reference/token-accounting.md': () => ({ ingest, measured: out }) });
fs.rmSync(base, { recursive: true, force: true });
