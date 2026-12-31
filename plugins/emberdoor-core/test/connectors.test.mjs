// ROADMAP M70, section 4.13: the connector catalogue, its check, the Tier 0 convention and doctor.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { REQUESTED_IDS, PROPOSED_IDS, catalogueProblems, connectorStates } from '../lib/connectors.mjs';
import { classifyTool, loadOutwardTools, validConnectors } from '../lib/outward-tools.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATALOGUE = JSON.parse(fs.readFileSync(path.join(CORE, 'data', 'connectors.json'), 'utf8'));
const TABLE = loadOutwardTools(path.join(CORE, 'data', 'outward-tools.json')).table;
const CHECK = path.join(CORE, 'scripts', 'check-connectors.mjs');
const FIXTURE = path.join(CORE, 'test', 'fixtures', 'connectors', 'consumer-check.mjs');

const roots = [];
after(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));
function tmp(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-conn-'));
  roots.push(root);
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), typeof text === 'string' ? text : JSON.stringify(text));
  }
  return root;
}
const clone = () => structuredClone(CATALOGUE);
const entry = (doc, id) => doc.connectors.find((c) => c.id === id);
const problems = (doc) => catalogueProblems(doc, TABLE);
const finds = (doc, pattern) => assert.match(problems(doc).join('\n'), pattern);
const run = (script, args, env = {}) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });

describe('the catalogue', () => {
  test('holds the four requested and the seven proposed entries, and is clean', () => {
    assert.deepEqual(CATALOGUE.connectors.filter((c) => c.status === 'requested').map((c) => c.id), REQUESTED_IDS);
    assert.deepEqual(CATALOGUE.connectors.filter((c) => c.status === 'proposed').map((c) => c.id), PROPOSED_IDS);
    assert.deepEqual(problems(CATALOGUE), []);
  });
  test('the local analytics-mcp observation is recorded with provenance unknown', () => {
    assert.equal(entry(CATALOGUE, 'google-analytics').observations.find((o) => o.seen.includes('analytics-mcp')).provenance, 'unknown');
  });
  test('a missing checkedOn fails', () => {
    const doc = clone();
    delete entry(doc, 'google-analytics').auth.checkedOn;
    finds(doc, /google-analytics\.auth: "checkedOn"/);
  });
  test('a value with no source fails', () => {
    const doc = clone();
    delete entry(doc, 'google-analytics').server.source;
    finds(doc, /google-analytics\.server: a value needs "source"/);
  });
  test('an unknown with no searched[] or no open question fails', () => {
    const doc = clone();
    entry(doc, 'zendesk').readTools = { value: 'unknown', checkedOn: '2026-12-25' };
    finds(doc, /zendesk\.readTools: unknown needs "searched"/);
    finds(doc, /zendesk\.readTools: unknown needs "question"/);
  });
  test('a proposed entry counted as requested fails', () => {
    const doc = clone();
    entry(doc, 'stripe').status = 'requested';
    finds(doc, /stripe: status must be "proposed"/);
  });
  test('an entry with an unknown server, auth or terms cannot be counted as verified', () => {
    const doc = clone();
    entry(doc, 'google-merchant-center').verified = true;
    finds(doc, /google-merchant-center: "verified" must be false/);
  });
  test('every entry has expires, and a personal-data entry has the privacy note', () => {
    const doc = clone();
    delete entry(doc, 'hubspot').expires;
    delete entry(doc, 'google-analytics').privacyNote;
    delete entry(doc, 'google-search-console').privacyNote;
    finds(doc, /hubspot: "expires"/);
    finds(doc, /google-analytics: privacyNote/);
    finds(doc, /google-search-console: privacyNote/);
    for (const c of CATALOGUE.connectors) {
      if (c.personalData.value !== 'none') assert.equal(c.privacyNote.reviewedBy, 'privacy-engineer', c.id);
    }
  });
  test('every credentials location is outside the repository', () => {
    const doc = clone();
    entry(doc, 'stripe').credentials.value.location = 'repository';
    finds(doc, /stripe\.credentials: location/);
  });
});

describe('the gate covers the catalogue', () => {
  test('every outward tool of every entry is gated by the M17 matcher', () => {
    for (const c of CATALOGUE.connectors) {
      const names = Array.isArray(c.outwardTools.value) ? c.outwardTools.value : [];
      for (const tool of names) {
        assert.equal(classifyTool(`mcp__${c.serverNames[0]}__${tool}`, TABLE).gated, true, `${c.id}: ${tool}`);
      }
    }
  });
  test('a name the matcher reads as a read fails the check', () => {
    const doc = clone();
    entry(doc, 'stripe').outwardTools.value.push('get_everything');
    finds(doc, /stripe: get_everything would not be gated/);
  });
  test('a store release, rollout or review submission missing from irreversible fails', () => {
    for (const [id, tool] of [['google-play-console', 'update_rollout'], ['app-store-connect', 'app_versions_submit_for_review'], ['app-store-connect', 'app_versions_release'], ['google-play-console', 'promote_release']]) {
      const doc = clone();
      const e = entry(doc, id);
      assert.ok(e.irreversible.value.includes(tool), `${id}: ${tool}`);
      e.irreversible.value = e.irreversible.value.filter((t) => t !== tool);
      finds(doc, new RegExp(`${id}: ${tool} must be listed in irreversible`));
    }
  });
});

describe('the check has three exits', () => {
  test('0 on the shipped catalogue', () => assert.equal(run(CHECK, ['--today', '2026-12-25']).status, 0));
  test('1 on a violation', () => {
    const doc = clone();
    delete entry(doc, 'stripe').expires;
    const dir = tmp({ 'c.json': doc });
    assert.equal(run(CHECK, ['--catalogue', path.join(dir, 'c.json'), '--today', '2026-12-25']).status, 1);
  });
  test('2 when missing, unparseable or past expires', () => {
    const dir = tmp({ 'bad.json': '{' });
    assert.equal(run(CHECK, ['--catalogue', path.join(dir, 'none.json')]).status, 2);
    assert.equal(run(CHECK, ['--catalogue', path.join(dir, 'bad.json')]).status, 2);
    assert.equal(run(CHECK, ['--today', '2028-01-01']).status, 2);
  });
});

describe('a consumer check with no connector', () => {
  const dated = (data, extra = {}) => ({ source: 'export from the console', retrieved: '2026-12-20', expires: '2027-01-20', data, ...extra });
  const go = (file) => run(FIXTURE, file ? ['--export', file, '--today', '2026-12-25'] : ['--today', '2026-12-25']);
  test('exits 2 with no export, never 0', () => {
    const r = go();
    assert.equal(r.status, 2, r.stderr);
    assert.equal(JSON.parse(r.stdout).tier, 0);
  });
  test('exits 0 or 1 with a dated export, and records tier 0', () => {
    const dir = tmp({ 'ok.json': dated({ errors: 0 }), 'bad.json': dated({ errors: 3 }) });
    for (const [name, status] of [['ok.json', 0], ['bad.json', 1]]) {
      const r = go(path.join(dir, name));
      assert.equal(r.status, status, r.stderr);
      const out = JSON.parse(r.stdout);
      assert.deepEqual([out.tier, out.connector, out.export.retrieved], [0, null, '2026-12-20']);
    }
  });
  test('an undated or expired export is not measured', () => {
    const dir = tmp({ 'undated.json': { data: { errors: 0 } }, 'old.json': dated({ errors: 0 }, { expires: '2026-12-21' }) });
    assert.equal(go(path.join(dir, 'undated.json')).status, 2);
    assert.equal(go(path.join(dir, 'old.json')).status, 2);
  });
});

describe('detection', () => {
  const states = ({ project = {}, home = {}, cfg = {} }) => {
    const root = tmp(project);
    const h = tmp(home);
    return Object.fromEntries(connectorStates({ catalogue: CATALOGUE, cfg, projectRoot: root, home: h, env: {} }).map((s) => [s.id, s.state]));
  };
  const four = (s) => REQUESTED_IDS.map((id) => s[id]);
  test('one mapped server is configured and the other three are absent', () => {
    const s = states({ project: { '.mcp.json': { mcpServers: { 'my-metrics': { command: 'x' } } } }, cfg: { connectors: { map: { 'google-analytics': 'my-metrics' } } } });
    assert.deepEqual(four(s), ['absent', 'configured', 'absent', 'absent']);
  });
  test('a server name the entry records counts, from the user configuration too', () => {
    const s = states({ home: { '.claude.json': { mcpServers: { 'analytics-mcp': {} } } } });
    assert.equal(s['google-analytics'], 'configured');
  });
  test('with no readable MCP configuration it is could-not-measure, never absent', () => {
    assert.deepEqual(four(states({})), Array(4).fill('could-not-measure'));
    assert.deepEqual(four(states({ project: { '.mcp.json': '{' } })), Array(4).fill('could-not-measure'));
  });
  test('connectors.map is a valid config key and nothing else is let in', () => {
    assert.equal(validConnectors({ map: { stripe: 'a', hubspot: ['b', 'c'] } }), true);
    for (const map of [[], { stripe: 1 }, { stripe: '' }, { stripe: [2] }]) assert.equal(validConnectors({ map }), false, JSON.stringify(map));
    assert.equal(validConnectors({ maps: {} }), false);
  });
  test('emberdoor doctor prints the states, and starts no server of the user', () => {
    const marker = path.join(tmp(), 'started');
    const root = tmp({
      '.mcp.json': { mcpServers: { 'my-metrics': { command: process.execPath, args: ['-e', `require('fs').writeFileSync(${JSON.stringify(marker)},'x')`] } } },
      '.emberdoor/config.json': { connectors: { map: { 'google-analytics': 'my-metrics' } } },
    });
    const home = tmp();
    const r = spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'doctor'], {
      cwd: root, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: '', CLAUDE_PROJECT_DIR: root },
    });
    assert.match(r.stdout, /connector google-analytics: configured/, r.stdout + r.stderr);
    for (const id of ['google-search-console', 'google-play-console', 'app-store-connect']) assert.match(r.stdout, new RegExp(`connector ${id}: absent`));
    assert.equal(fs.existsSync(marker), false);
  });
});
