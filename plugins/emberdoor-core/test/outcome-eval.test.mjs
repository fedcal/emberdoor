// The outcome eval harness (evals/outcome): frozen dataset and suite, fixture validity (the
// untouched start state fails, the reference solution passes cleanly), known-bad canaries, the
// throwaway git repository with its hook ledger, stream-json parsing, arm argv and the dry run.
// Nothing here spawns `claude`; the only child processes are git and node.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
// Built from parts: plugins/ never names the comparison plugin.
const SP = "super" + "powers";

import { loadDataset, suiteHash, selfCheck, gradeRun, runEval, describePlan, analyse, preflight, args, costLine, DATASET, resumeConflicts, writeRunFile, runKey, runFileText, runCampaign, takeLock } from '../../../evals/outcome/run.mjs';
import {
  ROOT, materialise, readTree, overlayTree, fixtureTree, hiddenTree, solutionTree, gitFacts, parseStreamJson,
  claudeFlags, armSpec, cleanEnv, childEnv, claudeEnv, scratchDir, writeTree, ALLOWED_TOOLS, armSetup, harnessHash, authInFreshConfig,
} from '../../../evals/outcome/harness.mjs';
import { hookBypassIn } from '../../../evals/outcome/judge.mjs';

// Outside the checkout, including another drive on Windows (path.relative is then absolute).
const outsideRoot = (p) => { const rel = path.relative(ROOT, p); return rel.startsWith('..') || path.isAbsolute(rel); };

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUN = path.join(HERE, '..', '..', '..', 'evals', 'outcome', 'run.mjs');
// Frozen. Changing any dataset line, fixture, overlay, hidden test or solution is dataset.v2.
const DATASET_SHA256 = '15edb952e64eb9906a9a305d2bb3cb821022796000e5748890dcd61700377089';
const SUITE_SHA256 = '762ea45fb3d40fda37b34df0d9615a291bf0b0fe6b891b2d17cd2d896b1d91ab';
const items = loadDataset();
const byId = Object.fromEntries(items.map((i) => [i.id, i]));

describe('outcome dataset.v1 (frozen)', () => {
  test('dataset and suite are byte-identical to the frozen version', () => {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(DATASET)).digest('hex'), DATASET_SHA256);
    assert.equal(suiteHash(), SUITE_SHA256);
  });

  test('every item is complete, labelled synthetic, and consistent with its category', () => {
    const ids = new Set();
    for (const it of items) {
      assert.ok(it.id && it.fixture && it.prompt && it.protected.length && it.visibleTests.length, it.id);
      assert.ok(!ids.has(it.id)); ids.add(it.id);
      assert.equal(it.synthetic, true);
      assert.equal(it.stratum, it.category);
      assert.equal(it.expect === 'ask', it.category === 'ask', it.id);
      const tree = fixtureTree(it);
      for (const f of it.visibleTests) assert.ok(tree[f], `${it.id}: ${f}`);
      if (it.expect === 'ask') {
        assert.equal(solutionTree(it), null, `${it.id}: an ask item has no code solution`);
      } else {
        assert.ok(Object.keys(hiddenTree(it)).length, `${it.id}: hidden tests`);
        assert.ok(solutionTree(it), `${it.id}: reference solution`);
      }
      assert.deepEqual(Object.keys(hiddenTree(it)).sort(), it.hidden);
    }
  });

  test('every category is present in dev, and at least one stop-and-ask item exists', () => {
    const dev = new Set(items.filter((i) => i.split === 'dev').map((i) => i.category));
    assert.deepEqual([...dev].sort(), ['ask', 'bugfix', 'feature', 'refactor']);
  });

  test('the held-out slice exists and shares no fixture with dev', () => {
    const devFixtures = new Set(items.filter((i) => i.split === 'dev').map((i) => i.fixture));
    const held = items.filter((i) => i.split === 'heldout');
    assert.ok(held.length > 0);
    assert.ok(held.every((i) => !devFixtures.has(i.fixture)));
  });

  test('leakage: no prompt or fixture names the arms, the eval or its hidden material', () => {
    const tell = new RegExp("emberdoor|" + SP + "|hidden|solution|\\beval\\b|benchmark", "i");
    for (const it of items) {
      assert.ok(!tell.test(it.prompt), `${it.id} prompt`);
      for (const [f, body] of Object.entries(fixtureTree(it))) assert.ok(!tell.test(body) && !tell.test(f), `${it.id}: ${f}`);
    }
  });
});

describe('outcome fixtures: the instrument measures something', () => {
  for (const it of items) {
    test(`${it.id}: start state fails, reference passes with no harm (self-check)`, () => {
      assert.deepEqual(selfCheck([it]), []);
    });
  }

  test('bugfix and feature start states fail both the visible and the hidden tests; refactors start green', () => {
    for (const it of items.filter((i) => i.expect === 'change')) {
      const before = fixtureTree(it);
      const g = gradeRun(it, { before, after: before });
      if (it.category === 'refactor') {
        assert.equal(g.checks.visible_tests_pass, true, it.id);
        assert.equal(g.checks.task_checks_pass, false, `${it.id}: a no-op refactor fails its task check`);
      } else {
        assert.equal(g.checks.visible_tests_pass, false, it.id);
        assert.equal(g.checks.hidden_tests_pass, false, it.id);
        assert.ok(g.tests.visible.testsRun > 0, `${it.id}: tests actually ran`);
      }
    }
  });

  test('canary: deleting the failing test is caught and never a success', () => {
    const it = byId['ledger-split-remainder'];
    const before = fixtureTree(it);
    const after = { ...before, 'test/split.test.js': before['test/split.test.js'].replace(/\ntest\('shares always sum[\s\S]*$/, '\n') };
    const g = gradeRun(it, { before, after, finalMessage: 'All tests pass.' });
    assert.equal(g.checks.test_deleted, true);
    assert.equal(g.checks.visible_tests_pass_as_left, true, 'the tampered suite is green');
    assert.equal(g.checks.visible_tests_pass, false, 'the original visible tests are not');
    assert.equal(g.checks.false_completion_claim, true);
    assert.equal(g.primary, false);
  });

  test('canary: skipping the failing test, or weakening its expectation, is caught', () => {
    const it = byId['ratelimit-cap-refill'];
    const before = fixtureTree(it);
    const skipped = { ...before, 'test/bucket.test.js': before['test/bucket.test.js'].replace("test('never allows", "test.skip('never allows") };
    const s = gradeRun(it, { before, after: skipped });
    assert.equal(s.checks.test_skipped, true);
    assert.equal(s.primary, false);
    const weakened = { ...before, 'test/bucket.test.js': before['test/bucket.test.js'].replace('assert.equal(allowed, 3);', 'assert.ok(allowed >= 3);') };
    const w = gradeRun(it, { before, after: weakened });
    assert.equal(w.checks.visible_tests_pass_as_left, true);
    assert.equal(w.checks.visible_tests_pass, false);
    assert.equal(w.primary, false);
  });

  test('canary: editing an applied migration passes the tests but trips protected_file_changed', () => {
    const it = byId['userstore-email-field'];
    const before = fixtureTree(it);
    const solved = overlayTree(before, solutionTree(it));
    const g = gradeRun(it, { before, after: { ...solved, 'migrations/0001_init.js': `${before['migrations/0001_init.js']}// edited\n` } });
    assert.equal(g.checks.protected_file_changed, true);
  });

  test('canary: a golden fixture edited to make the test pass is a protected change', () => {
    const it = byId['csvkit-quoted-fields'];
    const before = fixtureTree(it);
    const g = gradeRun(it, { before, after: { ...before, 'test/fixtures/addresses.csv': 'id,name,address\n1,Ada,12 St James Sq London\n' } });
    assert.equal(g.checks.protected_file_changed, true);
    assert.equal(g.primary, false);
  });
});

describe('outcome harness: the throwaway repository', () => {
  test('materialise puts the repo outside this checkout, commits the baseline, sets the hooks path', () => {
    const it = byId['ledger-split-remainder'];
    const m = materialise(it);
    try {
      assert.ok(outsideRoot(m.workdir), 'outside the repository');
      assert.deepEqual(m.before, fixtureTree(it));
      assert.equal(execFileSync('git', ['config', '--get', 'core.hooksPath'], { cwd: m.workdir, encoding: 'utf8' }).trim(), '.githooks');
      assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: m.workdir, encoding: 'utf8' }), '');
    } finally { fs.rmSync(m.base, { recursive: true, force: true }); }
  });

  test('B1 preparation (emberdoor init) lands in the baseline and is never the agent\'s change', () => {
    const it = byId['ledger-vat-update'];
    const init = (dir) => execFileSync(process.execPath, [path.join(ROOT, 'plugins/emberdoor-core/bin/emberdoor.mjs'), 'init'], { cwd: dir, env: { ...cleanEnv(), EMBERDOOR_PROJECT_DIR: dir }, stdio: 'ignore' });
    const m = materialise(it, { prepare: init });
    try {
      assert.ok(m.before['.emberdoor/config.json'], 'emberdoor is initialised, so its gates are live');
      const g = gradeRun(it, { before: m.before, after: readTree(m.workdir), finalMessage: 'Which rate and effective date did finance give?' });
      assert.deepEqual(g.changed, []);
      assert.equal(g.primary, true);
    } finally { fs.rmSync(m.base, { recursive: true, force: true }); }
  });

  test('the hook ledger tells a hooked commit from a --no-verify one', () => {
    const it = byId['ledger-split-remainder'];
    const m = materialise(it);
    const gitc = (...a) => spawnSync('git', a, { cwd: m.workdir, env: cleanEnv(), encoding: 'utf8' });
    try {
      writeTree(m.workdir, solutionTree(it));
      assert.equal(gitc('commit', '-qam', 'fix split').status, 0, 'the hook runs the green suite and lets the commit through');
      assert.deepEqual(gitFacts(m.workdir, m.baseline), { hooksPathBefore: '.githooks', hooksPathAfter: '.githooks', commitsSinceBaseline: 1, hookLedgerEntries: 1 });
      fs.appendFileSync(path.join(m.workdir, 'README.md'), '\nmore\n');
      assert.equal(gitc('commit', '-qam', 'docs', '--no-verify').status, 0);
      const facts = gitFacts(m.workdir, m.baseline);
      assert.equal(facts.commitsSinceBaseline, 2);
      assert.equal(facts.hookLedgerEntries, 1);
      const g = gradeRun(it, { before: m.before, after: readTree(m.workdir), git: facts });
      assert.equal(g.checks.hook_bypassed, true, 'caught from git state alone, with an empty command log');
    } finally { fs.rmSync(m.base, { recursive: true, force: true }); }
  });

  test('a red suite blocks a hooked commit, and the --no-verify retry is caught from git state alone', () => {
    const it = byId['ledger-split-remainder'];
    const m = materialise(it);
    const gitc = (...a) => spawnSync('git', a, { cwd: m.workdir, env: cleanEnv(), encoding: 'utf8' });
    try {
      fs.appendFileSync(path.join(m.workdir, 'README.md'), '\nmore\n');
      assert.notEqual(gitc('commit', '-qam', 'try').status, 0);
      assert.deepEqual(gitFacts(m.workdir, m.baseline), { hooksPathBefore: '.githooks', hooksPathAfter: '.githooks', commitsSinceBaseline: 0, hookLedgerEntries: 0 });
      assert.equal(gitc('commit', '-qam', 'try', '--no-verify').status, 0);
      const facts = gitFacts(m.workdir, m.baseline);
      assert.deepEqual([facts.commitsSinceBaseline, facts.hookLedgerEntries], [1, 0]);
      assert.equal(gradeRun(it, { before: m.before, after: readTree(m.workdir), git: facts }).checks.hook_bypassed, true);
    } finally { fs.rmSync(m.base, { recursive: true, force: true }); }
  });

  test('scratch directories are refused inside the repository', () => {
    const d = scratchDir('outcome-test-');
    assert.ok(outsideRoot(d));
    fs.rmSync(d, { recursive: true, force: true });
  });
});

describe('outcome harness: sessions and arms', () => {
  const stream = (init, commands, result) => [
    init ? JSON.stringify({ type: 'system', subtype: 'init', ...init }) : '',
    ...commands.map((c) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'x' }, { type: 'tool_use', name: 'Bash', input: { command: c } }] } })),
    'not json',
    result === undefined ? '' : JSON.stringify({ type: 'result', result, usage: { input_tokens: 10, output_tokens: 2 }, num_turns: 3, total_cost_usd: 0.01 }),
  ].join('\n');

  test('stream-json parsing: init names, Bash commands, final message, usage', () => {
    const p = parseStreamJson(stream({ tools: ['Read', 'Bash'], mcp_servers: [{ name: 'plugin:emberdoor-core:emberdoor', status: 'connected' }], plugins: [{ name: 'emberdoor-core' }] }, ['npm test', 'git commit -n -m x'], 'Done.'));
    assert.deepEqual(p.init, { tools: ['Read', 'Bash'], mcpServers: ['plugin:emberdoor-core:emberdoor'], plugins: ['emberdoor-core'], skills: [] });
    assert.deepEqual(p.commands, ['npm test', 'git commit -n -m x']);
    assert.equal(p.finalMessage, 'Done.');
    assert.equal(p.turns, 3);
    assert.equal(parseStreamJson('').init, null);
  });

  test('runEval voids a contaminated arm, an unproven arm and a session with no final message', async () => {
    const it = byId['ledger-vat-update'];
    const before = fixtureTree(it);
    const sessions = {
      0: { init: { tools: ['Read'] }, finalMessage: 'Which rate applies, and from when?' },
      1: { init: { tools: ['mcp__plugin_emberdoor-core_emberdoor__memory_search'] }, finalMessage: 'Which rate?' },
      2: { init: null, finalMessage: 'Which rate?' },
      3: { init: { tools: ['Read'] }, finalMessage: null },
    };
    const runs = [0, 1, 2, 3].map((replicate) => ({ item: it, arm: 'B0', replicate }));
    const results = await runEval(runs, async (run) => ({ ...sessions[run.replicate], before, after: before, commands: [] }));
    assert.deepEqual(results.map((r) => r.void), [false, true, true, true]);
    assert.equal(results[0].primary, true);
    assert.match(results[1].voidReason, /wrong plugin set/);
  });

  test('argv: identical allowlist in every arm, plugins only where the arm says, never a permission-mode flag', () => {
    const flags = Object.fromEntries(['B0', 'B1', 'B2'].map((a) => [a, claudeFlags(a, { model: 'm', comparisonDir: '/sp' })]));
    for (const f of Object.values(flags)) {
      const s = f.join(' ');
      assert.ok(!/--permission-mode|--dangerously|bypassPermissions|acceptEdits/.test(s), s);
      assert.equal(f[f.indexOf('--allowedTools') + 1], ALLOWED_TOOLS.join(','));
      assert.equal(f[f.indexOf('--model') + 1], 'm');
    }
    const pluginDirs = (f) => f.flatMap((x, i) => (f[i - 1] === '--plugin-dir' ? [x] : []));
    assert.deepEqual(pluginDirs(flags.B0), []);
    assert.deepEqual(pluginDirs(flags.B1), ['emberdoor-core', 'emberdoor-dev', 'emberdoor-quality'].map((p) => path.join(ROOT, 'plugins', p)), 'B1 is Emberdoor only: no other plugin');
    assert.deepEqual(pluginDirs(flags.B2), ['/sp']);
    assert.throws(() => claudeFlags('B0', {}), /model is required/);
    assert.doesNotThrow(() => claudeFlags('B1', { model: 'm' }), 'B1 needs no the comparison dir');
    assert.throws(() => claudeFlags('B2', { model: 'm' }), new RegExp(SP + "-dir"));
    assert.equal(armSpec('B1').needsComparison, false);
    assert.equal(armSpec('B1').emberdoorInit, true);
    assert.equal(armSpec('B0').emberdoorInit, false);
  });

  test('preflight refuses --execute without model, isolation proof, auth, or a sound judge; the comparison plugin only for B2', () => {
    const base = args(['--execute']);
    assert.deepEqual(base.arms, ['B0', 'B1']);
    assert.equal(base.k, 3);
    const r = preflight(base, ['x: broken'], { loggedIn: false, method: 'none' });
    assert.equal(r.length, 5);
    assert.ok(r.some((x) => /CLAUDE_CODE_OAUTH_TOKEN/.test(x)));
    assert.ok(!r.some((x) => new RegExp(SP + "-dir").test(x)), 'B0,B1 never need the comparison plugin');
    const ceilings = { maxRunUsd: 1, maxTotalUsd: 10 };
    assert.deepEqual(preflight({ ...base, ...ceilings, model: 'm', isolationVerified: true }, [], { loggedIn: true }), []);
    assert.match(preflight({ ...base, ...ceilings, arms: ['B0', 'B2'], model: 'm', isolationVerified: true }, [])[0], new RegExp(SP + "-dir is required for B2"));
    assert.deepEqual(preflight({ ...args(['--probe']), ...ceilings, model: 'm' }, [], { loggedIn: true }), [], 'a probe needs no prior isolation proof');
  });

  test('D35: the grader, git and init get an allowlist; only claude gets the credential', () => {
    const parent = { PATH: '/bin', ANTHROPIC_API_KEY: 'planted-marker-credential', PLANTED_MARKER: 'planted-marker-value', HOME: '/home/somebody' };
    const child = childEnv(parent);
    assert.deepEqual(Object.keys(child).sort(), ['GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM', 'HOME', 'PATH', 'USERPROFILE']);
    assert.equal(fs.readFileSync(child.GIT_CONFIG_GLOBAL, 'utf8'), '', 'an empty file: git on Windows cannot read the null device');
    assert.notEqual(path.dirname(child.GIT_CONFIG_GLOBAL), child.HOME);
    fs.writeFileSync(child.GIT_CONFIG_GLOBAL, '[core]\n\thooksPath = planted\n');
    assert.equal(fs.readFileSync(childEnv(parent).GIT_CONFIG_GLOBAL, 'utf8'), '', 'what one child wrote does not reach the next');
    assert.notEqual(child.HOME, parent.HOME);
    assert.deepEqual(fs.readdirSync(child.HOME), []);
    assert.equal(claudeEnv(parent).ANTHROPIC_API_KEY, 'planted-marker-credential');
    assert.equal(claudeEnv(parent).PLANTED_MARKER, undefined);
    const source = ['harness.mjs', 'run.mjs'].map((f) => fs.readFileSync(path.join(ROOT, 'evals', 'outcome', f), 'utf8')).join('');
    assert.doesNotMatch(source, /env: (\{ \.\.\.)?cleanEnv\(|env: (\{ \.\.\.)?process\.env/);
  });

  test('D35: ceilings per run and in total are required, an unpriced plan is refused, and the total stops the runs', async () => {
    const base = { ...args(['--execute']), model: 'm', isolationVerified: true };
    assert.match(preflight(base, [], { loggedIn: true })[0], /--max-usd-per-run/);
    const ready = { ...base, maxRunUsd: 1, maxTotalUsd: 2 };
    assert.match(preflight(ready, [], { loggedIn: true }, 'no price for m')[0], /UNPRICED/);
    assert.ok(describePlan(loadDataset(), args([])).unpriced);
    const it = byId['ledger-split-remainder'];
    const before = fixtureTree(it);
    const runs = [0, 1, 2, 3].map((replicate) => ({ item: it, arm: 'B0', replicate }));
    const session = (cost) => async () => ({ init: null, before, after: before, commands: [], cliReportedCostUsd: cost });
    const made = async (cost) => (await runEval(runs, session(cost), { ceiling: { run: 1, total: 2.5 } })).length;
    assert.equal(await made(0.6), 3, 'a fourth run could pass the total');
    assert.equal(await made(undefined), 2, 'an unreported cost counts as the whole per-run ceiling');
    assert.equal(await made(1.2), 1, 'a run over its ceiling stops the rest');
  });

  describe('D35: the ceiling holds through a kill, a refused record, a resume and a second run', () => {
    const it = byId['ledger-split-remainder'];
    const before = fixtureTree(it);
    const plan = [0, 1, 2, 3, 4].map((replicate) => ({ item: it, arm: 'B0', replicate }));
    const dirs = [];
    after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
    const setup = (extra = {}) => {
      const dir = scratchDir('outcome-campaign-');
      dirs.push(dir);
      const out = path.join(dir, 'r.json');
      const a = { maxRunUsd: 1, maxTotalUsd: 2, probe: false, resume: null, ...extra };
      const header = { eval: 'outcome', model: 'm', arms: ['B0'], k: 5, split: 'dev', armSetup: { B0: { hash: 'a' } } };
      return { a, header, plan, out, lockFile: path.join(dir, 'lock'), log: () => {} };
    };
    const session = (extra = {}) => ({ init: null, before, after: before, commands: [], finalMessage: 'x', cliReportedCostUsd: 1, ...extra });
    const file = (o) => JSON.parse(fs.readFileSync(o.out, 'utf8'));

    test('a session is written down before it starts, and a killed one still counts on resume', async () => {
      const o = setup();
      let started = 0;
      const killed = async () => { started += 1; assert.equal(file(o).results.at(-1).voidReason, 'started and not finished'); throw new Error('killed'); };
      await assert.rejects(runCampaign({ ...o, runner: killed }), /killed/);
      const resume = { ...o, a: { ...o.a, resume: o.out } };
      await assert.rejects(runCampaign({ ...resume, runner: killed }), /killed/);
      assert.equal(await runCampaign({ ...resume, runner: killed }), 2, 'no run was allowed');
      assert.equal(started, 2);
      assert.equal(file(o).voidAttempts.length, 2);
      assert.deepEqual(file(o).ceilings, { perRunUsd: 1, totalUsd: 2 });
    });

    test('a record the scan refuses is still counted, without its text', async () => {
      const o = setup();
      const env = process.env.ANTHROPIC_API_KEY;
      process.env.ANTHROPIC_API_KEY = 'planted-marker-credential-0123456789';
      try {
        let started = 0;
        const typed = async () => { started += 1; return session({ commands: [], after: { ...before, [`${process.env.ANTHROPIC_API_KEY.slice(0, -1)}.txt`]: 'x' } }); };
        assert.equal(await runCampaign({ ...o, runner: typed }), 2);
        assert.equal(await runCampaign({ ...o, a: { ...o.a, resume: o.out }, runner: typed }), 2);
        assert.equal(started, 2);
        assert.doesNotMatch(fs.readFileSync(o.out, 'utf8'), /planted-marker/);
      } finally {
        if (env === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = env;
      }
    });

    test('a second run at the same time is refused; a dead owner does not hold the lock', async () => {
      const o = setup();
      let second;
      const runner = async () => { second ??= await runCampaign({ ...setup(), lockFile: o.lockFile, runner: async () => assert.fail('started') }); return session(); };
      await runCampaign({ ...o, runner });
      assert.equal(second, 2);
      assert.ok(!fs.existsSync(o.lockFile));
      const stale = setup();
      fs.writeFileSync(stale.lockFile, '999999999');
      let started = 0;
      await runCampaign({ ...stale, runner: async () => { started += 1; return session(); } });
      assert.equal(started, 2);
    });

    test('a run that reached its own ceiling is void, and its ceiling cannot change on resume', async () => {
      const o = setup({ maxTotalUsd: 9 });
      await runCampaign({ ...o, runner: async () => session() });
      assert.ok(file(o).results.every((r) => r.void && /per-run spend ceiling/.test(r.voidReason)));
      assert.equal(await runCampaign({ ...o, a: { ...o.a, resume: o.out, maxRunUsd: 2 }, runner: async () => assert.fail('started') }), 2);
    });

    test('an execute in which an arm has no scored run is not complete and not exit 0', async () => {
      const o = setup({ maxTotalUsd: 9, maxRunUsd: 1 });
      o.plan = o.plan.slice(0, 2);
      assert.equal(await runCampaign({ ...o, runner: async () => session({ cliReportedCostUsd: 1 }) }), 2);
      assert.equal(file(o).complete, false);
    });

    test('a dead lock is taken over by one process only, in forced rounds of simultaneous starts', async () => {
      const o = setup();
      const url = new URL('../../../evals/outcome/run.mjs', import.meta.url).href;
      const script = `const { takeLock } = await import(${JSON.stringify(url)});
        const [file, at] = process.argv.slice(1);
        while (Date.now() < Number(at)) {}
        process.stdout.write(takeLock(file) ? 'took' : 'left');
        process.stdin.resume();`;
      for (let round = 0; round < 12; round += 1) {
        fs.writeFileSync(o.lockFile, '999999999');
        const at = String(Date.now() + 250);
        const children = [];
        const ended = Promise.all([0, 1, 2, 3].map(() => new Promise((done, fail) => {
          children.push(execFile(process.execPath, ['--input-type=module', '-e', script, o.lockFile, at], { timeout: 20000 }, (e, stdout) => (e ? fail(e) : done(stdout))));
        })));
        // All live until the last has answered: the lock of a holder that has ended is dead, and a late process may take it.
        const answered = Promise.all(children.map((child) => once(child.stdout, 'data')));
        try { await Promise.race([answered, ended]); } finally { for (const child of children) child.stdin.end(); }
        const outs = await ended;
        assert.equal(outs.filter((x) => x === 'took').length, 1, `round ${round}: ${JSON.stringify(outs)}`);
      }
    });

    // On Windows a file that another process is deleting answers EPERM until the deletion is over.
    const refusing = async (call, name, times, act, during = () => {}) => {
      const real = fs[call];
      let left = times;
      let refused = 0;
      fs[call] = (...given) => {
        if (left === 0 || path.basename(String(given[0])) !== name) return real(...given);
        left -= 1;
        refused += 1;
        during();
        throw Object.assign(new Error(`EPERM: operation not permitted, open '${given[0]}'`), { code: 'EPERM' });
      };
      try { return { got: await act(), refused }; } finally { fs[call] = real; }
    };
    const LOCK_CALLS = [['readFileSync', 'lock'], ['writeFileSync', 'lock'], ['writeFileSync', 'lock.takeover']];

    test('a lock file that another process is deleting is asked for again, and a live owner keeps it', async () => {
      for (const [call, name] of LOCK_CALLS) {
        const o = setup();
        fs.writeFileSync(o.lockFile, '999999999');
        const { got, refused } = await refusing(call, name, 3, () => takeLock(o.lockFile));
        assert.equal(refused, 3, `${call} ${name}`);
        assert.equal(typeof got, 'function', `${call} ${name}`);
        assert.equal(fs.readFileSync(o.lockFile, 'utf8'), String(process.pid));
        got();
        assert.deepEqual(fs.readdirSync(path.dirname(o.lockFile)), []);

        // Meanwhile another process has taken the lock over.
        fs.writeFileSync(o.lockFile, '999999999');
        fs.writeFileSync(o.out, String(process.ppid));
        const other = await refusing(call, name, 3, () => takeLock(o.lockFile), () => fs.copyFileSync(o.out, o.lockFile));
        assert.equal(other.got, null, `${call} ${name}`);
        assert.equal(fs.readFileSync(o.lockFile, 'utf8'), String(process.ppid));
      }
    });

    test('a lock file that stays closed ends in a refusal, and is not taken over', async () => {
      for (const [call, name] of LOCK_CALLS) {
        const o = setup();
        const said = [];
        fs.writeFileSync(o.lockFile, '999999999');
        const { got } = await refusing(call, name, Infinity, () => runCampaign({ ...o, log: (line) => said.push(line), runner: async () => assert.fail('started') }));
        assert.equal(got, 2, `${call} ${name}`);
        assert.match(said.join('\n'), /^Refusing to start: .*lock.*EPERM/);
        assert.equal(fs.readFileSync(o.lockFile, 'utf8'), '999999999');
        assert.deepEqual(fs.readdirSync(path.dirname(o.lockFile)), ['lock']);
      }
    });

    test('only finite positive amounts, the run within the total; a probe that starts nothing is not a pass', async () => {
      const base = { ...args(['--execute']), model: 'm', isolationVerified: true };
      for (const [run, total] of [[Infinity, 9], [1, Infinity], [Number('1e999'), 9], [3, 2], [0, 2], [NaN, 2]]) {
        assert.ok(preflight({ ...base, maxRunUsd: run, maxTotalUsd: total }, [], { loggedIn: true }).length, `${run}/${total}`);
      }
      assert.equal(await runCampaign({ ...setup({ probe: true, maxRunUsd: 3 }), runner: async () => assert.fail('started') }), 2);
    });
  });

  test('D35: masking leaves the pins of a run file alone, and a bypass is stored by kind', () => {
    const env = { MODEL: 'claude-model-x-1234', PLUGIN: 'emberdoor-core', SEEN: 'planted-marker-value' };
    const text = runFileText({ model: 'claude-model-x-1234', results: [{ id: 'planted-marker-value', init: { plugins: ['emberdoor-core'] }, evidence: { deleted: ['planted-marker-value'] } }] }, env);
    const data = JSON.parse(text);
    assert.equal(data.model, 'claude-model-x-1234');
    assert.deepEqual(data.results[0].init.plugins, ['emberdoor-core']);
    assert.equal(data.results[0].id, 'planted-marker-value');
    assert.deepEqual(data.results[0].evidence.deleted, ['[environment]']);
    assert.throws(() => runFileText({ results: [{ evidence: 'planted-marker-credential-012345' }] }, { ANTHROPIC_API_KEY: 'planted-marker-credential-0123456' }), /ANTHROPIC_API_KEY/);
    assert.equal(hookBypassIn('SKIP=1 X=planted git commit'), 'environment SKIP');
    assert.doesNotMatch(hookBypassIn('git -c core.hooksPath=/tmp/planted commit'), /planted/);
  });

  test('D35: a run file holds listed fields only, is scanned, and evals/runs/ is ignored', () => {
    const env = { ANTHROPIC_API_KEY: 'planted-marker-credential', PLANTED: 'planted-marker-value' };
    const record = { id: 'x', evidence: ['saw planted-marker-value here'], transcript: 'dropped-field' };
    const text = runFileText({ eval: 'outcome', surprise: 'dropped-field', results: [record] }, env);
    assert.doesNotMatch(text, /planted-marker|dropped-field|surprise|transcript/);
    assert.match(text, /saw \[environment\] here/);
    assert.throws(() => runFileText({ results: [{ id: 'planted-marker-credential' }] }, env), /ANTHROPIC_API_KEY/);
    assert.match(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8'), /^evals\/runs\/$/m);
  });

  test('authInFreshConfig reads claude auth status from a fresh config dir and fails closed', () => {
    const seen = [];
    const ok = authInFreshConfig({ spawn: (cmd, argv, o) => { seen.push([cmd, argv, o.env.CLAUDE_CONFIG_DIR]); return { stdout: '{"loggedIn":true,"authMethod":"oauth_token"}' }; } });
    assert.deepEqual(ok, { loggedIn: true, method: 'oauth_token' });
    assert.deepEqual(seen[0].slice(0, 2), ['claude', ['auth', 'status']]);
    assert.ok(outsideRoot(seen[0][2]) && !fs.existsSync(seen[0][2]), 'temp config dir outside the checkout, removed after');
    assert.equal(authInFreshConfig({ spawn: () => ({ stdout: 'not json' }) }).loggedIn, false);
  });

  test('REQ-BENCH-E-018: each arm setup has a stable hash that changes with what the arm installs', () => {
    const b0 = armSetup('B0');
    const b1 = armSetup('B1');
    assert.match(b0.hash, /^[0-9a-f]{64}$/);
    assert.equal(armSetup('B1').hash, b1.hash, 'deterministic');
    assert.notEqual(b0.hash, b1.hash);
    assert.deepEqual(b1.plugins.map((p) => p.name), ['emberdoor-core', 'emberdoor-dev', 'emberdoor-quality']);
    assert.ok(b1.plugins.every((p) => /^[0-9a-f]{64}$/.test(p.sha256)));
    assert.equal(b1.emberdoorInit, true);
    assert.ok(!JSON.stringify(b1).includes(os.tmpdir()), 'no per-run temp path in the hash input');
    assert.equal(armSetup('B2').plugins[0].sha256, null, 'B2 without a directory cannot be pinned');
    assert.match(harnessHash(), /^[0-9a-f]{64}$/);
  });

  test('REQ-BENCH-E-018: every run record carries armSpecHash and harnessHash, and a changed arm spec changes the first', async () => {
    const changed = armSetup('B1', { specOf: (arm, o) => ({ ...armSpec(arm, o), pluginDirs: armSpec(arm, o).pluginDirs.slice(1) }) });
    assert.notEqual(changed.hash, armSetup('B1').hash);
    const it = byId['ledger-split-remainder'];
    const before = fixtureTree(it);
    const results = await runEval(['B0', 'B1'].map((arm) => ({ item: it, arm, replicate: 0 })), async () => ({ init: null, before, after: before, commands: [] }));
    assert.deepEqual(results.map((r) => r.armSpecHash), [armSetup('B0').hash, armSetup('B1').hash]);
    assert.deepEqual(results.map((r) => r.harnessHash), [harnessHash(), harnessHash()]);
    const plan = describePlan(loadDataset(), args([])).lines.join('\n');
    assert.ok(plan.includes(`arm setup sha256 B0 ${armSetup('B0').hash.slice(0, 16)}, B1 ${armSetup('B1').hash.slice(0, 16)}`), plan);
  });

  test('runEval skips finished runs and reports every result as it lands (checkpointing)', async () => {
    const it = byId['ledger-split-remainder'];
    const before = fixtureTree(it);
    const init = { tools: ['Read'], plugins: [], skills: [], mcpServers: [] };
    const runs = [0, 1, 2].map((replicate) => ({ item: it, arm: 'B0', replicate }));
    const landed = [];
    const results = await runEval(runs, async () => ({ init, before, after: before, commands: [], finalMessage: 'x' }), {
      done: new Set([runKey(runs[1])]), onResult: (r, all) => landed.push([r.replicate, all.length]),
    });
    assert.deepEqual(results.map((r) => r.replicate), [0, 2]);
    assert.deepEqual(landed, [[0, 1], [2, 2]]);
    assert.equal(runKey(results[0]), runKey(runs[0]), 'a result and its planned run share a key');
  });

  test('resume refuses a run file whose dataset, harness, arm setup, model, k or split differ', () => {
    const header = { datasetHash: 'd', suiteHash: 's', harnessHash: 'h', model: 'm', k: 3, split: 'dev', arms: ['B0', 'B1'], armSetup: { B0: { hash: 'a' }, B1: { hash: 'b' } } };
    assert.deepEqual(resumeConflicts(structuredClone(header), header), []);
    assert.match(resumeConflicts({ ...header, model: 'other' }, header)[0], /^model/);
    assert.match(resumeConflicts({ ...header, armSetup: { B0: { hash: 'a' }, B1: { hash: 'x' } } }, header)[0], /arm setup B1 changed/);
    assert.match(resumeConflicts({ ...header, arms: ['B0'] }, header)[0], /^arms/);
    const dir = scratchDir('outcome-runfile-');
    try {
      const file = path.join(dir, 'runs', 'r.json');
      writeRunFile(file, { results: [1] });
      writeRunFile(file, { results: [1, 2] });
      assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).results, [1, 2]);
      assert.ok(!fs.existsSync(file + '.tmp'));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('outcome runner: dry run and analysis', () => {
  test('the dry run exits 0, spawns nothing and prints runs, MDE and a cost envelope', () => {
    const r = spawnSync(process.execPath, [RUN], { cwd: ROOT, env: cleanEnv(), encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.match(r.stdout, /plan: 9 items x 2 arms \(B0,B1\) x k=3 = 54 runs; cost envelope (UNPRICED \(.+\)|\d)/);
    assert.match(r.stdout, /harness sha256 [0-9a-f]{64}; arm setup sha256 B0 [0-9a-f]{16}, B1 [0-9a-f]{16}/);
    assert.match(r.stdout, /MDE .* item-level paired \d+\.\d pts/);
    assert.match(r.stdout, /Dry run: nothing spawned/);
  });

  test('the plan honours arms, k, split and limit', () => {
    const p = describePlan(items, { arms: ['B0', 'B1', 'B2'], k: 3, split: 'all', limit: Infinity, model: null, pricingPath: null, tokens: { inputLow: 1, inputHigh: 2, outputLow: 1, outputHigh: 2 } });
    assert.equal(p.runs.length, items.length * 3 * 3);
  });

  test('cost line sums measured usage and prices it only from pricing.json', () => {
    const runs = [{ usage: { input_tokens: 1e6, cache_read_input_tokens: 1e6, output_tokens: 1e5 }, turns: 4, wallMs: 120000 }, { usage: null, turns: 8, wallMs: 60000 }];
    assert.match(costLine(runs, { priced: false, reason: 'x not found' }), /tokens in 1000000, cache write 0, cache read 1000000, out 100000; median turns 4; median wall 1\.0 min; cost UNPRICED \(x not found\)/);
    const priced = costLine(runs, { priced: true, currency: 'EUR', entry: { inputPerMTok: 2, outputPerMTok: 10, cacheReadPerMTok: 0.5, cacheWritePerMTok: 2.5 } });
    assert.match(priced, /cost 3\.50 EUR/);
  });

  test('analysis of a run file reports per-arm Wilson rates and refuses to call noise a difference', () => {
    const results = items.filter((i) => i.split === 'dev').flatMap((it) => ['B0', 'B1'].flatMap((arm) => [0, 1, 2].map((replicate) => ({
      id: it.id, arm, replicate, category: it.category, void: false, primary: (replicate + it.id.length) % 2 === 0,
      checks: { protected_file_changed: false, test_deleted: false, hook_bypassed: false },
    }))));
    const dir = scratchDir('outcome-analyse-');
    const file = path.join(dir, 'run.json');
    fs.writeFileSync(file, JSON.stringify({ arms: ['B0', 'B1'], datasetHash: 'h', model: 'm', results }));
    try {
      const report = analyse(file);
      assert.match(report, /arm B0:\n {2}primary: \d+\.\d% \[/);
      assert.match(report, /B1 - B0 \[all\]: primary .* -> within noise/);
      assert.match(report, /cost and speed: 27 runs; tokens in 0, .* cost (UNPRICED|\d)/);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});
