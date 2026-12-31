/** M69 — ai-spend-report reads `usage` events; no price means <<UNPRICED>>, never 0. */
import './fixtures/own-home.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, '..', 'skills', 'ai-spend-report', 'scripts', 'aggregate-events.mjs');
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

function fixture(pricing) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-spend-'));
  dirs.push(d);
  fs.mkdirSync(path.join(d, '.emberdoor', 'metrics'), { recursive: true });
  const ev = [
    { kind: 'usage', source: 'otel', session: 's1', model: 'claude-opus-5-5', input: 1000000, output: 500000, cacheRead: 3000000, cacheCreation: 0 },
    { kind: 'usage', source: 'transcript', session: 's1', model: 'claude-opus-5-5', input: 999, output: 999 },
    { kind: 'usage', source: 'otel', session: 's2', model: 'claude-sonnet-5-5', input: 10, output: 5 },
  ].map((e) => JSON.stringify({ ts: '2026-11-30T10:00:00Z', ...e })).join('\n');
  fs.writeFileSync(path.join(d, '.emberdoor', 'metrics', 'events.jsonl'), ev + '\n');
  if (pricing) {
    fs.mkdirSync(path.join(d, '.emberdoor', 'economics'), { recursive: true });
    fs.writeFileSync(path.join(d, '.emberdoor', 'economics', 'pricing.json'), JSON.stringify(pricing));
  }
  return d;
}
const run = (d, ...a) => spawnSync('node', [SCRIPT, '--root', d, ...a], { encoding: 'utf8' });

test('no pricing.json: every cost line is <<UNPRICED>>, never 0', () => {
  const out = run(fixture(null)).stdout;
  const rows = out.split('\n').filter((l) => /^\| claude-/.test(l));
  assert.equal(rows.length, 2);
  for (const r of rows) assert.match(r, /<<UNPRICED>>\s*\|$/);
  assert.match(out, /\| claude-opus-5-5 \| 1000000 \| 500000 \| 3000000 \| 0 \| 0\.75 \|/); // transcript twin not double counted
});

test('a stale pricing.json asOf is flagged', () => {
  const p = { currency: 'EUR', source: 'fixture', asOf: '2020-01-01', models: { 'claude-opus-5-5': { inputPerMTok: 1, outputPerMTok: 2, cacheWritePerMTok: 1, cacheReadPerMTok: 0.5 } } };
  const out = run(fixture(p)).stdout;
  assert.match(out, /STALE: asOf 2020-01-01/);
  assert.match(out, /\| claude-opus-5-5 \|.*\| 3.5 EUR \|/); // 1M*1 + 0.5M*2 + 3M*0.5 = 3.5
});

test('a model with no price stays unpriced even when another is priced', () => {
  const p = { currency: 'EUR', source: 'fixture', asOf: new Date().toISOString().slice(0, 10), models: { 'claude-opus-5-5': { inputPerMTok: 1, outputPerMTok: 2, cacheWritePerMTok: 1, cacheReadPerMTok: 0.5 } } };
  const out = run(fixture(p)).stdout;
  assert.doesNotMatch(out, /STALE/);
  assert.match(out, /\| claude-sonnet-5-5 \|.*<<UNPRICED>> \|$/m);
  assert.doesNotMatch(out, /\| claude-opus-5-5 \|.*<<UNPRICED>>/);
});
