// M102: memory_search records the ids it returned, and `emberdoor memory prune` lists the facts never
// retrieved from those events. The shipped server and CLI are spawned.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { ensureDirs, writeFact } from '../lib/emberdoor.mjs';
import { neverRetrieved } from '../lib/memory-usage.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

function project() {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-memory-usage-')));
  made.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  ensureDirs(root);
  for (const [title, body] of [['Invoices use pnpm', 'About invoices.'], ['Refunds take a week', 'About refunds.'], ['Old rule on refunds', 'Gone.']]) writeFact(root, { title, body, type: 'convention' });
  return root;
}
const env = (root) => ({ ...process.env, EMBERDOOR_PROJECT_DIR: root });
function search(root, query) {
  const input = [{ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'memory_search', arguments: { query } } }].map((m) => JSON.stringify(m)).join('\n');
  return spawnSync(process.execPath, [path.join(CORE, 'mcp', 'server.mjs')], { cwd: root, env: env(root), input: `${input}\n`, encoding: 'utf8' });
}
const prune = (root) => spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'memory', 'prune'], { cwd: root, env: env(root), encoding: 'utf8' }).stdout;
const log = (root) => path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
const events = (root) => fs.readFileSync(log(root), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.kind === 'memory_search');

test('a search records the ids it returned, and prune lists the facts no search returned', () => {
  const root = project();
  search(root, 'invoices');
  assert.deepEqual(events(root).map((e) => e.facts), [['fact-0001']]);
  const out = prune(root);
  assert.match(out, /never retrieved by memory_search since \d{4}-\d{2}-\d{2} \(1 searches\): 2/);
  assert.ok(out.includes('fact-0002') && out.includes('fact-0003') && !out.includes('fact-0001'), out);
  assert.match(out, /a fact is not retired because nobody searched for it/);
});

test('a hit count alone says nothing: without recorded ids it could not be measured', () => {
  const root = project();
  assert.match(prune(root), /never retrieved: could-not-measure/);
  fs.appendFileSync(log(root), `${JSON.stringify({ ts: '2026-01-01T00:00:00Z', kind: 'memory_search', hits: 3 })}\n`);
  assert.equal(neverRetrieved(root).measured, false);
  assert.match(prune(root), /no search that recorded its facts/);
});

test('a search with no match counts as a search; ids that are no fact ids and superseded facts are left out', () => {
  const root = project();
  writeFact(root, { title: 'Old rule on refunds', body: 'Replaced.', type: 'convention' });
  search(root, 'zzqqnomatch');
  fs.appendFileSync(log(root), `${JSON.stringify({ ts: '2026-01-01T00:00:00Z', kind: 'memory_search', hits: 1, facts: ['fact-0002', 7, '../x'] })}\n`);
  const r = neverRetrieved(root);
  assert.deepEqual([r.measured, r.searches, r.since], [true, 2, '2026-01-01']);
  assert.deepEqual(r.never.map((f) => f.id), ['fact-0001', 'fact-0004']);
});
