// "Scan wide, strike narrow" rollout (ROADMAP M14, decision D3): the protocol is opt-in and OFF.
// With lateral.enabled absent or false no agent receives protocol text; with true a pilot agent
// receives the Card; the exempt list binds only when the pilot manifest turns enforcement on.
import './fixtures/own-home.mjs';
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { cardFor, extractCard, injectedAgents, bareAgentName, REFERENCE_FILE } from '../lib/lateral.mjs';
import { ensureDirs, paths } from '../lib/emberdoor.mjs';
import { checkLateral, EXEMPT } from '../../../scripts/lib/lateral-gate.mjs';
import { BEGIN, END, PILOT, agentFiles, renderBlock } from '../../../scripts/lib/lateral-card.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const HOOK = path.join(HERE, '..', 'hooks', 'lateral-inject.mjs');
const CARD = extractCard(fs.readFileSync(REFERENCE_FILE, 'utf8'));
const PILOT_AGENT = 'emberdoor-dev:solution-architect';

describe('cardFor', () => {
  test('lateral.enabled must be exactly true: absent, false and truthy look-alikes send nothing', () => {
    for (const lateralEnabled of [undefined, null, false, 'true', 1, {}, 'on']) {
      assert.equal(cardFor(PILOT_AGENT, { lateralEnabled }), null, String(lateralEnabled));
    }
    assert.equal(cardFor(PILOT_AGENT), null);
  });
  test('enabled sends the Card to every pilot agent, with or without the plugin prefix', () => {
    const names = [...injectedAgents()];
    assert.equal(names.length, 6);
    for (const n of names) {
      assert.equal(cardFor(n, { lateralEnabled: true }), CARD);
      assert.equal(cardFor(`emberdoor-x:${n}`, { lateralEnabled: true }), CARD);
    }
    assert.equal(bareAgentName('a:b:c'), 'c');
  });
  test('enabled still sends nothing to an agent outside the pilot set or with no name', () => {
    assert.equal(cardFor('emberdoor-dev:spring-engineer', { lateralEnabled: true }), null);
    assert.equal(cardFor(undefined, { lateralEnabled: true }), null);
  });
  test('an unreadable Card or manifest fails to "no protocol", never to a partial one', () => {
    assert.equal(cardFor(PILOT_AGENT, { lateralEnabled: true, referenceFile: '/nonexistent/ref.md' }), null);
    assert.equal(cardFor(PILOT_AGENT, { lateralEnabled: true, pilotFile: '/nonexistent/pilot.json' }), null);
  });
});

describe('lateral-inject hook (SubagentStart)', () => {
  let root;
  before(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-inject-')); ensureDirs(root); });
  after(() => fs.rmSync(root, { recursive: true, force: true }));
  const setConfig = (cfg) => fs.writeFileSync(paths(root).config, JSON.stringify(cfg));
  const fire = (agent, cwd = root, raw = null) => {
    const r = spawnSync(process.execPath, [HOOK], { input: raw ?? JSON.stringify({ cwd, hook_event_name: 'SubagentStart', agent_type: agent }), encoding: 'utf8', cwd });
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '');
    return r.stdout;
  };

  test('OFF: config absent, empty, false, or malformed injects zero bytes', () => {
    for (const cfg of [{}, { lateral: {} }, { lateral: { enabled: false } }, { lateral: { enabled: 'true' } }, { lateral: true }]) {
      setConfig(cfg);
      assert.equal(fire(PILOT_AGENT), '', JSON.stringify(cfg));
    }
    fs.writeFileSync(paths(root).config, '{not json');
    assert.equal(fire(PILOT_AGENT), '');
  });
  test('OFF: before emberdoor init the hook says nothing and creates nothing', () => {
    const fresh = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-inject-noinit-'));
    assert.equal(fire(PILOT_AGENT, fresh), '');
    assert.ok(!fs.existsSync(path.join(fresh, '.emberdoor')));
    fs.rmSync(fresh, { recursive: true, force: true });
    assert.equal(fire(PILOT_AGENT, root, '{not json'), '');
  });
  test('ON: a pilot agent receives exactly the Card as SubagentStart additionalContext', () => {
    setConfig({ lateral: { enabled: true } });
    const out = JSON.parse(fire(PILOT_AGENT));
    assert.equal(out.hookSpecificOutput.hookEventName, 'SubagentStart');
    assert.equal(out.hookSpecificOutput.additionalContext, CARD);
    assert.equal(out.decision, undefined);
  });
  test('ON: an agent outside the pilot set still receives nothing', () => {
    setConfig({ lateral: { enabled: true } });
    assert.equal(fire('emberdoor-dev:spring-engineer'), '');
  });
  test('the switch is reversible by configuration alone: on, then off, sends nothing again', () => {
    setConfig({ lateral: { enabled: true } });
    assert.notEqual(fire(PILOT_AGENT), '');
    setConfig({ lateral: { enabled: false } });
    assert.equal(fire(PILOT_AGENT), '');
  });
});

describe('static text: no agent file carries the protocol', () => {
  test('no repository agent contains a block, a sentinel or the Card heading line', () => {
    const heading = CARD.split('\n')[0].slice(0, 30);
    for (const f of agentFiles(REPO)) {
      const text = fs.readFileSync(path.join(REPO, f), 'utf8');
      assert.ok(!text.includes(BEGIN) && !text.includes(END), f);
      assert.ok(!text.includes(heading), f);
    }
  });
  test('the hook is the only SubagentStart registration and it is exec form', () => {
    const hooks = JSON.parse(fs.readFileSync(path.join(REPO, 'plugins/emberdoor-core/hooks/hooks.json'), 'utf8')).hooks;
    const start = hooks.SubagentStart.flatMap((g) => g.hooks);
    assert.equal(start.length, 1);
    assert.equal(start[0].command, 'node');
    assert.match(start[0].args.join(' '), /lateral-inject\.mjs$/);
  });
});

describe('validate-assets lateral gate', () => {
  let root;
  const write = (rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
  const agent = (rel, name, extra = '') => write(rel, `---\nname: ${name}\ndescription: d\n---\n\nBody.\n${extra}`);
  const setPilot = (agents, enforceAllAgents) => write(PILOT, JSON.stringify({ version: 1, agents, enforceAllAgents }));
  const setExempt = (exempt) => write(EXEMPT, JSON.stringify({ version: 1, exempt }));
  before(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-gate-')); });
  after(() => fs.rmSync(root, { recursive: true, force: true }));
  const reset = (enforce = false) => {
    fs.rmSync(path.join(root, 'plugins'), { recursive: true, force: true });
    agent('plugins/p/agents/alpha.md', 'alpha');
    agent('plugins/p/agents/beta.md', 'beta');
    setPilot([{ name: 'alpha', file: 'plugins/p/agents/alpha.md', family: 'x' }], enforce);
    setExempt([]);
  };

  test('the repository itself is clean', () => {
    const r = checkLateral({ root: REPO });
    assert.equal(r.status, 'clean', r.errors.join('\n'));
    assert.ok(r.agentsChecked >= 81);
  });
  test('enforcement off (shipped): an agent in neither list is fine', () => {
    reset(false);
    assert.equal(checkLateral({ root }).status, 'clean');
  });
  test('enforcement on: an agent in neither list fails, and an exemption with a reason clears it', () => {
    reset(true);
    const bad = checkLateral({ root });
    assert.equal(bad.status, 'drift');
    assert.match(bad.errors.join(), /agent "beta" is neither in the lateral pilot set nor exempt/);
    setExempt([{ name: 'beta', reason: 'writes no code and reads no task; the protocol has nothing to scan' }]);
    assert.equal(checkLateral({ root }).status, 'clean');
  });
  test('enforcement on: an empty or blank reason does not exempt', () => {
    reset(true);
    for (const reason of ['', '   ', undefined]) {
      setExempt([{ name: 'beta', reason }]);
      const r = checkLateral({ root });
      assert.equal(r.status, 'drift');
      assert.match(r.errors.join(), /empty reason/);
    }
  });
  test('exemptions are policed even with enforcement off: zombie, duplicate, and pilot-and-exempt', () => {
    reset(false);
    setExempt([{ name: 'ghost', reason: 'gone' }]);
    assert.match(checkLateral({ root }).errors.join(), /zombie exemption/);
    setExempt([{ name: 'beta', reason: 'a' }, { name: 'beta', reason: 'b' }]);
    assert.match(checkLateral({ root }).errors.join(), /listed twice/);
    setExempt([{ name: 'alpha', reason: 'a' }]);
    assert.match(checkLateral({ root }).errors.join(), /either injected or exempt/);
  });
  test('a static block in any agent fails; a stale or misplaced pilot entry fails', () => {
    reset(false);
    agent('plugins/p/agents/beta.md', 'beta', `\n${renderBlock('card')}\n`);
    assert.match(checkLateral({ root }).errors.join(), /beta\.md: carries a lateral-strike block/);
    reset(false);
    setPilot([{ name: 'alpha', file: 'plugins/p/agents/elsewhere.md' }, { name: 'nobody', file: 'x' }], false);
    const msg = checkLateral({ root }).errors.join('\n');
    assert.match(msg, /"alpha" is at plugins\/p\/agents\/alpha\.md/);
    assert.match(msg, /"nobody" is not an agent/);
  });
  test('a missing manifest is unmeasured, never clean', () => {
    reset(false);
    fs.rmSync(path.join(root, EXEMPT));
    const r = checkLateral({ root });
    assert.equal(r.status, 'unmeasured');
    assert.match(r.unmeasured.join(), /lateral-exempt\.json/);
  });
});
