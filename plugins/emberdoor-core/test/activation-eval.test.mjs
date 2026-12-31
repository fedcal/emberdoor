// The activation eval (evals/activation, ROADMAP M103): inventory, cases, the plan, its refusals, the
// transcript parser and the verdicts. Nothing here starts `claude`: one test puts a trap in its place.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CASES, ROOT, args, describePlan, execute, refusals, reportLines, trialFlags } from '../../../evals/activation/run.mjs';
import { activeFacts, writeFact } from '../lib/emberdoor.mjs';
import { coverage, finished, firedAssets, inventory, loadCases, matchAssets, offered, planTrials, sharedPhrases, summarise, triggerPhrases, worstHalfWidth } from '../../../evals/activation/lib.mjs';

const RUN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'evals', 'activation', 'run.mjs');
// Frozen: a changed case is cases.v2.jsonl, or two runs cannot be compared.
// Pinned again when the product was renamed: only the product name differs from the first freeze, and no run had used the set.
const CASES_SHA256 = '286569881e314a27f7a522d8e4c5a00f2396cdc35eda23dc8c7567622b6ca553';
const CHOICE_SHA256 = '1a6d600c077eb43a5d19d6b77deb77ca4fb0665cdb1c14a73fbff9f591bae8de';
const cases = loadCases(CASES);
const temps = [];
after(() => temps.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'act-')); temps.push(d); return d; };
const cli = (argv, env = {}) => spawnSync(process.execPath, [RUN, ...argv], { encoding: 'utf8', env: { ...process.env, ...env } });

const line = (o) => JSON.stringify(o);
const call = (name, input, extra = {}) => line({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] }, ...extra });
const init = (skills, agents) => line({ type: 'system', subtype: 'init', skills, agents });
const done = line({ type: 'result', subtype: 'success', is_error: false });

describe('cases', () => {
  test('are byte-identical to the frozen version', () => {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(CASES)).digest('hex'), CASES_SHA256);
  });
  test('each asset has two requests that should load it, one in each language, and a near miss', () => {
    for (const id of new Set(cases.map((c) => c.asset))) {
      const mine = cases.filter((c) => c.asset === id);
      assert.deepEqual(mine.map((c) => `${c.expect}/${c.lang}`), ['fires/en', 'fires/it', 'near-miss/en'], id);
    }
    assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
  });
  test('no request that should load an asset gives its name away', () => {
    for (const c of cases.filter((x) => x.expect === 'fires')) assert.ok(!c.prompt.toLowerCase().includes(c.asset.split(':')[1].toLowerCase()), `${c.id}: ${c.prompt}`);
  });
  test('every case names a shipped asset that the model may choose', () => {
    assert.deepEqual(coverage(inventory(ROOT).assets, cases).orphan, []);
  });
});

describe('the requests that were only read', () => {
  const file = path.join(ROOT, 'evals', 'activation', 'choice.v1.jsonl');
  const read = loadCases(file);
  test('are byte-identical to the frozen version', () => {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), CHOICE_SHA256);
  });
  test('are 40, in the format of the cases, for assets that ship, and each says that no model was run', () => {
    assert.deepEqual([read.length, new Set(read.map((c) => c.id)).size, new Set(read.map((c) => c.prompt)).size], [40, 40, 40]);
    assert.deepEqual(['en', 'it'].map((l) => read.filter((c) => c.lang === l).length), [20, 20]);
    const { assets } = inventory(ROOT);
    assert.deepEqual(coverage(assets, read.flatMap((c) => [c, ...(c.also ?? []).map((asset) => ({ asset }))])).orphan, []);
    for (const c of read) {
      assert.deepEqual([c.kind, c.expect, c.origin, c.judged], [assets.find((a) => a.id === c.asset).kind, 'fires', 'generated', 'judged by reading, no model was run'], c.id);
      assert.equal(['weaker', 'wrong'].includes(c.reading), Boolean(c.read), c.id);
    }
  });
});

describe('inventory', () => {
  test('lists what has no case, and keeps skills only the user can start apart', () => {
    const root = tmp();
    const write = (f, b) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), b); };
    write('plugins/emberdoor-x/skills/one/SKILL.md', '---\nname: one\ndescription: a\n---\n');
    write('plugins/emberdoor-x/skills/two/SKILL.md', '---\nname: two\ndescription: b\ndisable-model-invocation: true\n---\n');
    write('plugins/emberdoor-x/agents/three.md', '---\nname: three\ndescription: c\n---\n');
    const { assets, commandOnly } = inventory(root);
    assert.deepEqual(assets.map((a) => a.id), ['emberdoor-x:one', 'emberdoor-x:three']);
    assert.deepEqual(commandOnly.map((a) => a.id), ['emberdoor-x:two']);
    assert.deepEqual(coverage(assets, [{ asset: 'emberdoor-x:one' }]).missing, ['emberdoor-x:three']);
  });
  test('the command exits 1 while an asset has no case', () => {
    const r = cli(['--inventory']);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^\d+\/\d+ assets have cases/);
  });
});

describe('the plan', () => {
  test('a dry run prints runs, precision, cost or UNPRICED and the plan id, and starts no process', () => {
    const bin = tmp(); const marker = path.join(bin, 'started');
    fs.writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\necho x > '${marker}'\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(bin, 'claude.cmd'), `@echo x > "${marker}"\r\n`);
    const r = cli(['--assets', 'emberdoor-core:*', '--trials', '3'], { PATH: `${bin}${path.delimiter}${process.env.PATH}` });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Runs: +99 \(66 that should load the asset, 33 near misses/);
    assert.match(r.stdout, /up to \d+ points away on either side/);
    assert.match(r.stdout, /Cost: +UNPRICED/);
    assert.match(r.stdout, /Plan: +[0-9a-f]{16}\nDry run: nothing was started\./);
    assert.ok(!fs.existsSync(marker));
  });
  test('is priced from the pricing file, never from a number in the code', () => {
    const pricing = path.join(tmp(), 'p.json');
    fs.writeFileSync(pricing, line({ currency: 'USD', asOf: '2026-12-24', models: { 'claude-x-1': { inputPerMTok: 1, outputPerMTok: 5, cacheWritePerMTok: 1.25, cacheReadPerMTok: 0.1 } } }));
    const d = describePlan(args(['--assets', 'emberdoor-core:memory', '--trials', '1', '--model', 'claude-x-1', '--pricing', pricing]));
    assert.equal(d.plan.length, 3);
    assert.match(d.lines.join('\n'), /Cost: +0\.01 to 0\.37 USD \(prices of 2026-12-24\)/);
  });
  test('its id changes with the model, the cap, the trials and a description', () => {
    const id = (extra) => describePlan(args(['--assets', 'emberdoor-core:memory', '--model', 'claude-x-1', '--cap', '0.5', ...extra])).hash;
    assert.equal(id([]), id([]));
    assert.notEqual(id([]), id(['--trials', '6']));
    assert.notEqual(id([]), describePlan(args(['--assets', 'emberdoor-core:memory', '--model', 'claude-x-1', '--cap', '0.6'])).hash);
    assert.notEqual(id([]), describePlan(args(['--assets', 'emberdoor-core:memory', '--model', 'claude-y-1', '--cap', '0.5'])).hash);
  });
  test('more runs narrow the interval', () => {
    assert.ok(worstHalfWidth(10) > worstHalfWidth(40));
    assert.equal(worstHalfWidth(0), null);
  });
  test('patterns choose assets, and a zero or a fraction of a trial is refused', () => {
    assert.deepEqual(matchAssets('a:*,b:x', ['a:one', 'b:x', 'b:y', 'ab:z']), ['a:one', 'b:x']);
    for (const trials of [0, 1.5, NaN]) assert.throws(() => planTrials(cases, { assets: [], trials }));
  });
});

describe('refusing to spend', () => {
  const a = args(['--model', 'claude-x-1', '--cap', '0.5', '--approval', 'fact-0100']);
  const plan = [{}];
  const ok = { id: 'fact-0100', type: 'decision', body: 'I approve plan abc123, at most 0.50 USD a run.' };
  test('starts only with a decision fact that names this plan', () => {
    assert.deepEqual(refusals(a, { hash: 'abc123', plan, facts: [ok] }), []);
    assert.equal(refusals(a, { hash: 'other', plan, facts: [ok] }).length, 1, 'the plan changed after the approval');
    assert.equal(refusals(a, { hash: 'abc123', plan, facts: [{ ...ok, type: 'domain' }] }).length, 1);
    assert.equal(refusals(a, { hash: 'abc123', plan, facts: [] }).length, 1);
  });
  test('a fact written through the memory library is accepted, and refused once it is replaced', () => {
    const root = tmp();
    const { id } = writeFact(root, { title: 'Activation run approved', body: 'I approve plan abc123, at most 0.50 USD a run.', type: 'decision' });
    const mine = { ...a, approval: id };
    assert.deepEqual(refusals(mine, { hash: 'abc123', plan, facts: activeFacts(root) }), []);
    writeFact(root, { title: 'Activation run approved', body: 'Withdrawn.', type: 'decision' });
    assert.equal(refusals(mine, { hash: 'abc123', plan, facts: activeFacts(root) }).length, 1);
  });
  test('needs a full model id, a cap, a plan and a sign-in', () => {
    const r = refusals({ ...a, model: 'sonnet', cap: NaN }, { hash: 'abc123', plan: [], facts: [ok], auth: { loggedIn: false, method: 'none' } });
    assert.equal(r.length, 4);
  });
  test('the command exits 2 and says why', () => {
    const r = cli(['--execute', '--assets', 'emberdoor-core:memory']);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Refusing to execute:[\s\S]*--approval/);
  });
  test('a trial carries its own cap, loads only the kernel and the asset\'s plugin, and has no tool that changes anything', () => {
    const f = trialFlags({ asset: 'emberdoor-quality:test-plan', prompt: 'x' }, a, '/p');
    assert.equal(f[f.indexOf('--max-budget-usd') + 1], '0.5');
    assert.deepEqual(f.filter((x, i) => f[i - 1] === '--plugin-dir').map((x) => path.basename(x)), ['emberdoor-core', 'emberdoor-quality']);
    for (const t of ['Bash', 'Write', 'Edit', 'WebFetch']) assert.ok(f[f.indexOf('--disallowedTools') + 1].split(',').includes(t));
  });
});

describe('reading a transcript', () => {
  test('a Skill call and an Agent call count for exactly the asset they name', () => {
    assert.deepEqual(firedAssets([call('Skill', { skill: 'emberdoor-pmo:write-requirements' }), done].join('\n')), ['emberdoor-pmo:write-requirements']);
    assert.deepEqual(firedAssets(call('Agent', { subagent_type: 'emberdoor-pmo:backlog-manager' })), ['emberdoor-pmo:backlog-manager']);
  });
  test('talking about an asset, another tool, a broken line and a subagent\'s own call do not count', () => {
    const out = ['not json', line({ type: 'assistant', message: { content: [{ type: 'text', text: 'I could use emberdoor-core:memory' }] } }), call('Read', { skill: 'emberdoor-core:memory' }), call('Skill', { skill: 'emberdoor-core:memory' }, { parent_tool_use_id: 't1' })].join('\n');
    assert.deepEqual(firedAssets(out), []);
  });
  test('an empty or failed run is void; one stopped at its turn limit is finished', () => {
    assert.equal(finished(''), false);
    assert.equal(finished(line({ type: 'result', subtype: 'error_during_execution', is_error: true })), false);
    assert.equal(finished(line({ type: 'result', subtype: 'error_max_turns', is_error: true })), true);
    assert.equal(finished(done), true);
  });
});

describe('silence', () => {
  const plan = planTrials(cases, { assets: ['emberdoor-core:memory'], trials: 1 }).filter((t) => t.expect === 'fires');
  const verdict = (stdout) => execute({ plan, ids: ['emberdoor-core:memory'] }, {}, {}, { runTrial: () => stdout })[0].verdict;
  test('counts only when the session listed the asset', () => {
    assert.equal(offered(init(['emberdoor-core:memory']), 'emberdoor-core:memory'), true);
    assert.equal(offered(init([], ['emberdoor-core:memory']), 'emberdoor-core:memory'), true);
    assert.equal(verdict([init(['emberdoor-core:memory']), done].join('\n')), 'SILENT');
    assert.equal(verdict([init(['emberdoor-core:handoff']), done].join('\n')), 'NOT_MEASURED');
    assert.equal(verdict(done), 'NOT_MEASURED');
  });
});

describe('verdicts', () => {
  const ids = ['p:one', 'p:two', 'q:three'];
  const r = (fired, over = {}) => ({ id: 'c', asset: 'p:one', expect: 'fires', origin: 'generated', fired, void: false, ...over });
  const verdict = (results) => summarise(results, ids)[0];
  test('FIRES, FLAKY, SILENT and SIBLING', () => {
    assert.equal(verdict([r(['p:one']), r(['p:one'])]).verdict, 'FIRES');
    assert.equal(verdict([r(['p:one']), r([])]).verdict, 'FLAKY');
    assert.equal(verdict([r([]), r(['q:three'])]).verdict, 'SILENT');
    const s = verdict([r(['p:two']), r([])]);
    assert.equal(s.verdict, 'SIBLING');
    assert.deepEqual(s.siblings, ['p:two']);
  });
  test('void runs leave the rate, and only void runs are NOT_MEASURED, never SILENT', () => {
    const row = verdict([r(['p:one']), r([], { void: true })]);
    assert.equal(row.fires.n, 1);
    assert.equal(row.void, 1);
    assert.equal(verdict([r([], { void: true })]).verdict, 'NOT_MEASURED');
  });
  test('two of two is reported with its wide interval', () => {
    assert.match(reportLines([verdict([r(['p:one']), r(['p:one'])])])[0], /loaded 2 of 2 \(95% 34-100%\)/);
  });
  test('a full pass over a plan saves after each trial and counts near misses apart', () => {
    const plan = planTrials(cases, { assets: ['emberdoor-core:memory'], trials: 2 });
    const saved = [];
    const rows = execute({ plan, ids: ['emberdoor-core:memory'] }, {}, { eval: 'activation' }, {
      runTrial: () => [call('Skill', { skill: 'emberdoor-core:memory' }), done].join('\n'), save: (d) => saved.push(d.complete),
    });
    assert.deepEqual(saved, [false, false, false, false, false, true]);
    assert.equal(rows[0].verdict, 'OVERFIRES', 'it loads for everything, so loading says nothing');
    assert.deepEqual([rows[0].falseFires.x, rows[0].falseFires.n], [2, 2]);
  });
  test('an asset that also loads on its near miss is a finding, never FIRES', () => {
    const near = (fired) => r(fired, { expect: 'near-miss' });
    assert.equal(verdict([r(['p:one']), r(['p:one']), near(['p:one'])]).verdict, 'OVERFIRES');
    assert.equal(verdict([r(['p:one']), r([]), near(['p:one'])]).verdict, 'OVERFIRES');
    assert.equal(verdict([r(['p:one']), near(['p:two'])]).verdict, 'FIRES');
  });
});

describe('the exit code of a report', () => {
  const row = (verdict, over = {}) => ({ asset: 'p:one', verdict, fires: { x: 2, n: 2, p: 1, low: 0.34, high: 1 }, falseFires: { x: 0, n: 1, p: 0, low: 0, high: 0.8 }, siblings: [], void: 0, ...over });
  const report = (data) => { const f = path.join(tmp(), 'run.json'); fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data)); return cli(['--report', f]); };
  test('0 only for a finished run in which each asset loaded, and only when it should', () => {
    assert.equal(report({ complete: true, assets: [row('FIRES')] }).status, 0);
    for (const v of ['OVERFIRES', 'FLAKY', 'SILENT', 'SIBLING']) assert.equal(report({ complete: true, assets: [row('FIRES'), row(v)] }).status, 1, v);
  });
  test('2 when nothing was measured: no rows, not finished, missing or not a report', () => {
    assert.equal(report({ complete: true, assets: [] }).status, 2);
    assert.equal(report({ complete: false, assets: [row('FIRES')] }).status, 2);
    for (const bad of ['null', '{}', '{']) { const r = report(bad); assert.equal(r.status, 2, bad); assert.doesNotMatch(r.stderr, /\n\s+at /); }
    const r = cli(['--report', path.join(tmp(), 'missing.json')]);
    assert.equal(r.status, 2); assert.match(r.stderr, /missing\.json/); assert.doesNotMatch(r.stderr, /\n\s+at /);
  });
});

describe('a mistyped command', () => {
  for (const [what, argv, says] of [
    ['an unknown option', ['--asset', 'emberdoor-core:memory'], /unknown option --asset/],
    ['a stray word', ['emberdoor-core:memory'], /unknown option emberdoor-core:memory/],
    ['an option without its value', ['--assets', '--execute'], /--assets needs a value/],
    ['a name that no asset has', ['--assets', `emberdoor-core:memory,${['emberdoor-core', 'memroy'].join(':')}`], /is called \S+:memroy/],
    ['no trials', ['--trials', '0'], /--trials must be a whole number/],
  ]) test(`${what} is exit 2 with a sentence, and plans nothing`, () => {
    const r = cli(argv);
    assert.equal(r.status, 2, r.stdout); assert.match(r.stderr, says); assert.doesNotMatch(r.stderr, /\n\s+at /); assert.doesNotMatch(r.stdout, /Runs:/);
  });
});

describe('shared trigger phrases (Q62)', () => {
  test('come from the "Use when" part only, and need two words that carry meaning', () => {
    const p = triggerPhrases('Builds a payment page. Use when a payment fails twice, or in the end. Do not use when a refund is asked.');
    assert.ok(p.has('a payment fails') && p.has('payment fails twice'));
    assert.ok(![...p].some((x) => /builds|refund|in the end/.test(x)), [...p].join('|'));
  });
  test('a pair is listed with the phrases it shares, unless they are common to many', () => {
    const a = (id, d) => ({ id, description: `Use when ${d}.` });
    const all = [a('x', 'a payment fails twice'), a('y', 'a payment fails twice today'), a('z', 'someone asks for lunch')];
    assert.deepEqual(sharedPhrases(all).pairs.map((q) => [q.a, q.b, q.phrases.length]), [['x', 'y', 2]]);
    assert.deepEqual(sharedPhrases(all, { maxDocs: 1 }).pairs, []);
  });
});
