// "Scan wide, strike narrow" (ROADMAP §4.1, M13/M14): the strike.v1 cross-field rules, the STRIKE:
// trailer, the Card guard script (--check, --rollback), and the strike-check hook at every setting.
// The switch itself (lateral.enabled, the injection hook, the exempt list) is lateral-rollout.test.mjs.
import './fixtures/own-home.mjs';
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { strikeProblems, parseStrikeLine, scanBudget } from '../lib/strike.mjs';
import { ensureDirs, paths, readConfig } from '../lib/emberdoor.mjs';
import { extractCard, renderBlock, stripBlock, BEGIN, END, REFERENCE, PILOT } from '../../../scripts/lib/lateral-card.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const HOOK = path.join(HERE, '..', 'hooks', 'strike-check.mjs');
const SYNC = path.join(REPO, 'scripts', 'sync-lateral-card.mjs');

const angle = (variable, kind = 'conventional', extra = {}) => ({ variable, kind, summary: `${variable} angle`, ...extra });
const cross = angle('who owns ordering', 'cross-domain', { carriesOver: 'batching', breaks: 'no locality' });
const checks3 = [1, 2, 3].map((i) => ({ cause: `c${i}`, check: `grep -n x f${i}`, result: 'not-run' }));
const scan = (over = {}) => ({ mode: 'scan', class: 'complicated', why: 'w', reframe: 'r', angles: [angle('where state lives'), angle('sync or async', 'minimal'), cross], chosen: 0, rejected: [{ angle: 1, reason: 'x' }], invertChecks: checks3, reScans: 0, ...over });

describe('strikeProblems', () => {
  test('accepts a coherent scan and a coherent skip', () => {
    assert.deepEqual(strikeProblems(scan()), []);
    assert.deepEqual(strikeProblems({ mode: 'skip', class: 'clear', why: 'rename' }), []);
  });
  test('a skip is only for clear tasks and carries no angles', () => {
    assert.match(strikeProblems({ mode: 'skip', class: 'complex', why: 'x' }).join(), /only allowed for class "clear"/);
    assert.match(strikeProblems({ mode: 'skip', class: 'clear', why: 'x', angles: [cross] }).join(), /carries no angles/);
  });
  test('a full scan needs 3 angles, a cross-domain one with its mapping, and 3 checks', () => {
    assert.match(strikeProblems(scan({ angles: [angle('a'), cross] })).join(), /at least 3 angles/);
    assert.match(strikeProblems(scan({ angles: [angle('a'), angle('b'), angle('c')] })).join(), /one cross-domain angle/);
    assert.match(strikeProblems(scan({ angles: [angle('a'), angle('b'), angle('c', 'cross-domain')] })).join(), /without both carriesOver and breaks/);
    assert.match(strikeProblems(scan({ invertChecks: checks3.slice(0, 1) })).join(), /at least 3 inversion checks/);
  });
  test('effort medium lowers the budget to 2 angles and 1 check', () => {
    assert.deepEqual(scanBudget('medium'), { angles: 2, invertChecks: 1, crossDomain: false });
    assert.deepEqual(strikeProblems(scan({ effort: 'medium', angles: [angle('a'), angle('b')], invertChecks: checks3.slice(0, 1), rejected: [] })), []);
  });
  test('catches theatre: one variable, a phantom chosen angle, chosen-and-rejected, a scanned clear task', () => {
    assert.match(strikeProblems(scan({ angles: [angle('x'), angle('x', 'minimal'), { ...cross, variable: 'x' }] })).join(), /same decision variable/);
    assert.match(strikeProblems(scan({ chosen: 7 })).join(), /chosen must index/);
    assert.match(strikeProblems(scan({ rejected: [{ angle: 0, reason: 'r' }] })).join(), /both chosen and rejected/);
    assert.match(strikeProblems(scan({ class: 'clear' })).join(), /skipped, not scanned/);
    assert.deepEqual(strikeProblems(null), ['record must be an object']);
  });
});

describe('parseStrikeLine', () => {
  test('reads both trailers and nothing else', () => {
    assert.deepEqual(parseStrikeLine('done\nSTRIKE: skip (clear) - one documented rename'), { mode: 'skip', class: 'clear', why: 'one documented rename' });
    assert.deepEqual(parseStrikeLine('STRIKE: scan - .emberdoor/blackboard/w/x.strike.json'), { mode: 'scan', path: '.emberdoor/blackboard/w/x.strike.json' });
    assert.equal(parseStrikeLine('I considered a STRIKE: scan - inline'), null);
    assert.equal(parseStrikeLine(undefined), null);
  });
});

describe('Card', () => {
  const reference = fs.readFileSync(path.join(REPO, REFERENCE), 'utf8');
  test('the reference is at most 120 lines and its Card at most 10', () => {
    assert.ok(reference.replace(/\n$/, '').split('\n').length <= 120);
    assert.ok(extractCard(reference).split('\n').length <= 10);
  });
  test('the Card no longer asks the agent to look for a marker: sending it is the opt-in (decision D3)', () => {
    assert.doesNotMatch(extractCard(reference), /Emberdoor lateral: on/);
    assert.match(extractCard(reference).split('\n')[0], /enabled the protocol/);
  });
  test('stripBlock removes a block, leaves a clean file alone and refuses unbalanced sentinels', () => {
    const agent = '---\nname: a\n---\n\n# A\n\nFirst paragraph.\n\n## Rest\n';
    const withBlock = agent.replace('First paragraph.\n', `First paragraph.\n\n${renderBlock('card')}\n`);
    assert.equal(stripBlock(agent).state, 'clean');
    const out = stripBlock(withBlock);
    assert.equal(out.state, 'stripped');
    assert.ok(!out.text.includes(BEGIN) && out.text.includes('First paragraph.') && out.text.includes('## Rest'));
    assert.match(stripBlock(`${agent}${END}\n${BEGIN}\n`).state, /^error/);
    assert.match(stripBlock(withBlock + renderBlock('again')).state, /^error/);
  });
});

describe('sync-lateral-card.mjs', () => {
  let root;
  before(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-lateral-'));
    const pilot = JSON.parse(fs.readFileSync(path.join(REPO, PILOT), 'utf8'));
    for (const f of [REFERENCE, PILOT, ...pilot.agents.map((a) => a.file)]) {
      fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
      fs.copyFileSync(path.join(REPO, f), path.join(root, f));
    }
  });
  after(() => fs.rmSync(root, { recursive: true, force: true }));
  const run = (...a) => spawnSync(process.execPath, [SYNC, '--root', root, ...a], { encoding: 'utf8' });
  const file = () => path.join(root, 'plugins/emberdoor-dev/agents/solution-architect.md');

  test('--check exits 0 on the pilot set as committed: no agent carries a block', () => {
    const r = run('--check');
    assert.equal(r.status, 0, r.stdout);
    assert.equal((r.stdout.match(/: current/g) || []).length, 6);
  });
  test('--check exits 1 when an agent carries a static block, names the file, and writes nothing', () => {
    const original = fs.readFileSync(file(), 'utf8');
    const dirty = original.replace('\n---\n', `\n---\n\n${renderBlock('card')}\n`);
    assert.notEqual(dirty, original);
    fs.writeFileSync(file(), dirty);
    const r = run('--check');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /solution-architect\.md: carries a static block/);
    assert.equal(fs.readFileSync(file(), 'utf8'), dirty, '--check must not write');
    assert.equal(run().status, 0, 'the plain mode cleans it');
    assert.ok(!fs.readFileSync(file(), 'utf8').includes(BEGIN));
    assert.equal(run('--check').status, 0);
  });
  test('--rollback removes a block from every agent under the root, and is idempotent', () => {
    const original = fs.readFileSync(file(), 'utf8');
    fs.writeFileSync(file(), original.replace('\n---\n', `\n---\n\n${renderBlock('card')}\n`));
    const first = run('--rollback');
    assert.equal(first.status, 0, first.stdout);
    assert.match(first.stdout, /rolled back plugins\/emberdoor-dev\/agents\/solution-architect\.md/);
    assert.ok(!fs.readFileSync(file(), 'utf8').includes(BEGIN));
    assert.match(run('--rollback').stdout, /no agent carried a block/);
  });
  test('an oversized Card fails --check', () => {
    const ref = path.join(root, REFERENCE);
    const original = fs.readFileSync(ref, 'utf8');
    fs.writeFileSync(ref, `${original.trimEnd()}\n${Array.from({ length: 12 }, (_, i) => `extra line ${i}`).join('\n')}\n`);
    const r = run('--check');
    fs.writeFileSync(ref, original);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /Card has \d+ lines/);
  });
});

describe('strike-check hook', () => {
  let root;
  before(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-strike-')); ensureDirs(root); });
  after(() => fs.rmSync(root, { recursive: true, force: true }));
  const setConfig = (cfg) => fs.writeFileSync(paths(root).config, JSON.stringify(cfg));
  const fire = (input, cwd = root, raw = null) => {
    const r = spawnSync(process.execPath, [HOOK], { input: raw ?? JSON.stringify({ cwd, hook_event_name: 'SubagentStop', ...input }), encoding: 'utf8' });
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '');
    return r.stdout.trim() ? JSON.parse(r.stdout) : null;
  };
  const bare = { agent_type: 'emberdoor-dev:solution-architect', last_assistant_message: 'Here is the ADR.' };

  test('ships off: the default config says nothing, even for a pilot agent with no trace', () => {
    assert.equal(readConfig(root).config.lateralStrike, 'off');
    assert.deepEqual(readConfig(root).config.lateral, { enabled: false });
    setConfig({});
    assert.equal(fire(bare), null);
  });
  test('stays silent when lateral is not enabled, before init, on bad stdin, and under stop_hook_active', () => {
    setConfig({ lateralStrike: 'block', lateral: { enabled: false } });
    assert.equal(fire(bare), null);
    setConfig({ lateralStrike: 'block', lateral: { enabled: true } });
    const fresh = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-strike-noinit-'));
    assert.equal(fire(bare, fresh), null);
    assert.ok(!fs.existsSync(path.join(fresh, '.emberdoor')), 'must not create .emberdoor before init');
    fs.rmSync(fresh, { recursive: true, force: true });
    assert.equal(fire({}, root, '{not json'), null);
    assert.equal(fire({ ...bare, stop_hook_active: true }), null);
  });
  test('ignores agents outside the pilot list and replies that carry a STRIKE line', () => {
    setConfig({ lateralStrike: 'block', lateral: { enabled: true } });
    assert.equal(fire({ ...bare, agent_type: 'emberdoor-dev:spring-engineer' }), null);
    assert.equal(fire({ ...bare, last_assistant_message: 'ok\nSTRIKE: skip (clear) - documented rename' }), null);
  });
  test('warn adds context and never blocks; block sends the agent back once', () => {
    setConfig({ lateralStrike: 'warn', lateral: { enabled: true } });
    const warned = fire(bare);
    assert.equal(warned.decision, undefined);
    assert.match(warned.hookSpecificOutput.additionalContext, /no `STRIKE:` line/);
    setConfig({ lateralStrike: 'block', lateral: { enabled: true } });
    const blocked = fire(bare);
    assert.equal(blocked.decision, 'block');
    assert.match(blocked.reason, /solution-architect\.strike/);
  });
  test('a malformed lateral setting is refused and the safe default used', () => {
    setConfig({ lateralStrike: 'loud', lateral: true });
    const { config, issues } = readConfig(root);
    assert.equal(config.lateralStrike, 'off');
    assert.deepEqual(config.lateral, { enabled: false });
    assert.equal(issues.length, 2);
  });
});
