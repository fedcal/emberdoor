/**
 * The M17 `emberdoor doctor` connector-tier line (lib/connector-tiers.mjs): ok, fail, cnm and note,
 * each on fixture probe results, so no MCP server is started here.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';

import { connectorTierCheck, gateRegistered, defaultFiles } from '../lib/connector-tiers.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = defaultFiles(CORE);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-tiers-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const write = (name, text) => { const f = path.join(tmp, name); fs.writeFileSync(f, text); return f; };

const emberdoor = { name: 'emberdoor', status: 'healthy', tools: ['memory_search', 'memory_write', 'blackboard_write'] };
const acme = { name: 'acme', status: 'healthy', tools: ['list_invoices', 'send_invoice', 'create_refund'] };

describe('connector-tier doctor line', () => {
  test('the shipped hooks.json registers the gate', () => {
    assert.deepEqual(gateRegistered(files.hooksJsonFile), { registered: true });
  });

  test('ok: lists Tier 1 reads and Tier 2 tools per healthy server', () => {
    const r = connectorTierCheck({ results: [emberdoor, acme], cfg: {}, ...files });
    assert.equal(r.status, 'ok', r.label);
    assert.match(r.label, /2 healthy server\(s\); 2 Tier 2 tool\(s\), each gated with ask/);
    assert.match(r.detail, /emberdoor: Tier 1 reads 0, local 3, Tier 2 outward 0, irreversible 0/);
    assert.match(r.detail, /acme: Tier 1 reads 1, local 0, Tier 2 outward 1, irreversible 1/);
  });

  test('fail: Tier 2 tools exposed while enforcement is off or connectors.gate is false', () => {
    for (const cfg of [{ enforcement: 'off' }, { connectors: { gate: false } }]) {
      const r = connectorTierCheck({ results: [acme], cfg, ...files });
      assert.equal(r.status, 'fail', JSON.stringify(cfg));
      assert.match(r.label, /2 Tier 2 tool\(s\) exposed while the gate is off/);
    }
  });

  test('note: the gate off with no measured Tier 2 tool, saying third-party servers are not seen', () => {
    const r = connectorTierCheck({ results: [emberdoor], cfg: { connectors: { gate: false } }, ...files });
    assert.equal(r.status, 'note');
    assert.match(r.label, /does not start third-party connector servers/);
  });

  test('emberdoor doctor prints the connector-tier line in an initialised project', (t) => {
    const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-tiers-doctor-'));
    t.after(() => fs.rmSync(proj, { recursive: true, force: true }));
    fs.mkdirSync(path.join(proj, '.git'));
    const env = { ...process.env, EMBERDOOR_PROJECT_DIR: proj };
    delete env.CLAUDE_PROJECT_DIR;
    const cli = path.join(CORE, 'bin', 'emberdoor.mjs');
    spawnSync('node', [cli, 'init'], { cwd: proj, env, encoding: 'utf8' });
    const r = spawnSync('node', [cli, 'doctor'], { cwd: proj, env, encoding: 'utf8', timeout: 3000 });
    assert.match(r.stdout, /connector tiers: /, r.stdout);
    assert.doesNotMatch(r.stdout, /FAIL\s+connector tiers/);
  });

  test('fail: the gate is not registered in hooks.json', () => {
    const hooks = write('hooks.json', JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [] }] } }));
    const r = connectorTierCheck({ results: [acme], cfg: {}, tableFile: files.tableFile, hooksJsonFile: hooks });
    assert.equal(r.status, 'fail');
    assert.match(r.label, /not registered/);
  });

  test('cnm: a missing or malformed table, or an unreadable hooks.json', () => {
    assert.equal(connectorTierCheck({ results: [acme], cfg: {}, tableFile: path.join(tmp, 'none.json'), hooksJsonFile: files.hooksJsonFile }).status, 'cnm');
    assert.equal(connectorTierCheck({ results: [acme], cfg: {}, tableFile: write('bad.json', '{"schema":"x"}'), hooksJsonFile: files.hooksJsonFile }).status, 'cnm');
    assert.equal(connectorTierCheck({ results: [acme], cfg: {}, tableFile: files.tableFile, hooksJsonFile: path.join(tmp, 'nope.json') }).status, 'cnm');
  });

  test('note, not cnm: no healthy server measured (so a project with no connector keeps its exit code)', () => {
    for (const results of [[], [{ name: 'emberdoor', status: 'could-not-measure' }]]) {
      const r = connectorTierCheck({ results, cfg: {}, ...files });
      assert.equal(r.status, 'note');
      assert.match(r.label, /Tier 0/);
    }
  });

  test('connectors.toolClasses is applied as the gate applies it', () => {
    const r = connectorTierCheck({ results: [acme], cfg: { connectors: { toolClasses: { read: ['^mcp__acme__send_invoice$'] } } }, ...files });
    assert.match(r.detail, /acme: Tier 1 reads 2, local 0, Tier 2 outward 0, irreversible 1/);
  });
});
