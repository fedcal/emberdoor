/**
 * Every hook's declared failure policy, proved against the real script (ROADMAP M95).
 *
 * `data/hook-registry.json` declares, per hook, what a crash and an unreadable payload do:
 * `deny` (the call is blocked: exit 2, the reason on stderr, nothing on stdout), `block-once`
 * (the turn is sent back once, and the next failure passes) or `no-opinion` (nothing that
 * blocks, asks or sends a turn back). A declaration nothing checks is
 * documentation, so each hook of each plugin gets its own tests here, and the hook is spawned as
 * the process Claude Code starts (AUTHORING.md section 1.7).
 *
 * The classes and what they must declare:
 *  - `gate`      PreToolUse and PreSkillShellCommand: a crash and unreadable input DENY;
 *  - `stop-gate` Stop and SubagentStop: a crash and unreadable input BLOCK ONCE, then pass
 *                (lib/stop-gate.mjs, issue #231); the last section proves they cannot loop;
 *  - `context`, `record`: never an opinion.
 * A crash is induced by `fixtures/crash-preload.mjs`.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import { loadHookRegistry } from '../lib/hook-registry.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
const CRASH_PRELOAD = pathToFileURL(path.join(HERE, 'fixtures', 'crash-preload.mjs')).href;

const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });

/** An initialised project in which every switch of every hook is on, with `more` settings. */
function project(more = {}) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-policy-')));
  tmpRoots.push(dir);
  fs.mkdirSync(path.join(dir, '.git'));
  ensureDirs(dir);
  fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify({
    enforcement: 'gate', lateral: { enabled: true }, lateralStrike: 'block', verifyOnStop: true,
    growth: { claimGuard: true }, business: { actionLedger: true }, ...more,
  }));
  return dir;
}

function spawnHook(script, stdin, cwd, nodeArgs = []) {
  const env = { ...process.env };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.EMBERDOOR_PROJECT_DIR;
  return spawnSync(process.execPath, [...nodeArgs, script], { input: stdin, encoding: 'utf8', cwd, env, timeout: 3000 });
}

/** Does the output block the call, ask about it, or send the turn back? */
function opinionOf(r) {
  if (r.status === 2) return 'deny';
  const out = String(r.stdout || '').trim();
  if (!out.startsWith('{')) return 'none';
  let parsed;
  try { parsed = JSON.parse(out); } catch { return 'none'; }
  const decision = parsed?.hookSpecificOutput?.permissionDecision;
  if (decision === 'deny' || decision === 'ask') return decision;
  if (parsed?.decision === 'block') return 'block';
  return 'none';
}

function assertDeny(r, label) {
  assert.equal(r.error, undefined);
  assert.equal(r.status, 2, `${label}: expected an exit-2 deny, got exit ${r.status}\nstdout: ${r.stdout}\nstderr: ${r.stderr}`);
  assert.equal(r.stdout, '', `${label}: an exit-2 deny carries nothing on stdout`);
  assert.ok(String(r.stderr).trim(), `${label}: an exit-2 deny carries its reason on stderr`);
}

function assertNoOpinion(r, label) {
  assert.equal(r.error, undefined);
  assert.equal(opinionOf(r), 'none', `${label}: expected no opinion, got exit ${r.status}\nstdout: ${r.stdout}\nstderr: ${r.stderr}`);
}

function assertBlockOnce(r, label) {
  assert.equal(r.error, undefined);
  assert.equal(opinionOf(r), 'block', `${label}: expected the turn sent back, got exit ${r.status}\nstdout: ${r.stdout}\nstderr: ${r.stderr}`);
  assert.match(JSON.parse(r.stdout).reason, /could not check this turn/);
  assert.doesNotMatch(`${r.stdout}${r.stderr}`, /induced crash/, 'the message of the error can carry payload text and must not reach the reason');
}

const POLICY_OF_CLASS = { gate: 'deny', 'stop-gate': 'block-once' };

const loaded = loadHookRegistry({ pluginsDir: PLUGINS });
const byScript = new Map();
for (const reg of loaded.registrations) {
  const file = path.join(PLUGINS, reg.plugin, 'hooks', reg.script);
  if (!byScript.has(file)) byScript.set(file, { ...reg, events: [] });
  byScript.get(file).events.push(reg.event);
}

test('the registry loads clean, so every hook below is a registered one', () => {
  assert.deepEqual({ unregistered: loaded.unregistered, stale: loaded.stale, invalid: loaded.invalid, unreadable: loaded.unreadable },
    { unregistered: [], stale: [], invalid: [], unreadable: [] });
  assert.ok(byScript.size >= 16, `expected at least 16 hook scripts, found ${byScript.size}`);
});

test('a class declares the failure policy that class must have', () => {
  for (const hook of byScript.values()) {
    const expected = POLICY_OF_CLASS[hook.class] ?? 'no-opinion';
    assert.deepEqual(hook.failure, { crash: expected, unreadableInput: expected }, `${hook.plugin}/${hook.script} (${hook.class})`);
  }
});

test('a hook hooks.json marks onFailure "block" is declared a gate, and only a gate is', () => {
  for (const reg of loaded.registrations) {
    assert.equal(reg.onFailure === 'block', reg.class === 'gate', `${reg.plugin}/${reg.script} on ${reg.event}: onFailure ${reg.onFailure}, class ${reg.class}`);
  }
});

for (const [file, hook] of byScript) {
  const name = `${hook.plugin}/${hook.script}`;
  describe(`${name} (${hook.class}): crash ${hook.failure.crash}, unreadable input ${hook.failure.unreadableInput}`, () => {
    for (const [label, stdin] of [['invalid JSON', '{"tool_name": "Bash", "tool_input": {'], ['empty stdin', ''], ['a JSON array', '[1]']]) {
      test(`unreadable input (${label}) gives ${hook.failure.unreadableInput}`, () => {
        const dir = project();
        const r = spawnHook(file, stdin, dir);
        if (hook.failure.unreadableInput === 'deny') assertDeny(r, `${name} on ${label}`);
        else if (hook.failure.unreadableInput === 'block-once') {
          assertBlockOnce(r, `${name} on ${label}`);
          assertNoOpinion(spawnHook(file, stdin, dir), `${name} on ${label}, the next time`);
        } else assertNoOpinion(r, `${name} on ${label}`);
      });
    }

    for (const event of [...new Set(hook.events)]) {
      test(`a crash on ${event} gives ${hook.failure.crash}`, () => {
        // A payload each hook gets past its first checks with, and no `cwd`: the preload throws
        // when the hook reads it.
        const payload = {
          hook_event_name: event, tool_name: 'Write', session_id: 'policy-test',
          tool_input: { file_path: 'notes.md', content: 'x', command: 'echo x' },
          last_assistant_message: 'All tests pass and the work is complete.', agent_type: 'solution-architect',
          prompt: 'what did we decide about the database schema', trigger: 'auto',
        };
        // A refused hand-off loses its report, so stop-verify sends a subagent back only where the project asked for that.
        const onlyIfAsked = hook.id === 'stop-verify' && event === 'SubagentStop';
        if (onlyIfAsked) assertNoOpinion(spawnHook(file, JSON.stringify(payload), project(), ['--import', CRASH_PRELOAD]), `${name} crashing on ${event}, by default`);
        const dir = project(onlyIfAsked ? { verify: { refuse: 'claims' } } : {});
        const r = spawnHook(file, JSON.stringify(payload), dir, ['--import', CRASH_PRELOAD]);
        if (hook.failure.crash === 'block-once') {
          assertBlockOnce(r, `${name} crashing on ${event}`);
          assertNoOpinion(spawnHook(file, JSON.stringify(payload), dir, ['--import', CRASH_PRELOAD]), `${name} crashing on ${event}, the next time`);
        } else if (hook.failure.crash === 'deny') {
          assertDeny(r, `${name} crashing on ${event}`);
          assert.doesNotMatch(r.stderr, /induced crash/, 'the message of the error can carry payload text and must not reach the reason');
        } else {
          assert.notEqual(r.status, 2, `${name} crashing on ${event}: a hook that is not a gate must never deny\nstderr: ${r.stderr}`);
          assertNoOpinion(r, `${name} crashing on ${event}`);
        }
      });
    }
  });
}

/**
 * Issue #231: a stop gate that fails blocks once and then passes. The property that matters is
 * the bound: whatever the cause and however often it repeats, the same gate never blocks twice
 * in a row in a project, so it cannot hold a session in a loop.
 */
describe('a stop gate blocks once on a failure and can never loop (#231)', () => {
  const stopGates = [...byScript].filter(([, hook]) => hook.class === 'stop-gate');
  const RUNS = 12;
  const payload = (extra = {}) => JSON.stringify({
    hook_event_name: 'Stop', session_id: 'loop-test', agent_type: 'solution-architect',
    last_assistant_message: 'All tests pass and the work is complete.', ...extra,
  });
  const CAUSES = [
    ['unreadable input', 'unreadable-input', '{"last_assistant_message": "All te', []],
    ['a crash', 'crash', payload(), ['--import', CRASH_PRELOAD]],
  ];
  const metricsOf = (dir, id) => {
    const folder = path.join(dir, '.emberdoor', 'metrics');
    if (!fs.existsSync(folder)) return [];
    return fs.readdirSync(folder).filter((f) => f.endsWith('.jsonl'))
      .flatMap((f) => fs.readFileSync(path.join(folder, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)))
      .filter((e) => e.kind === 'gate_could_not_measure' && e.gate === id);
  };
  const markersIn = (dir) => {
    const scratch = path.join(dir, '.emberdoor', 'scratch');
    return fs.existsSync(scratch) ? fs.readdirSync(scratch).filter((f) => f.startsWith('stop-gate-')) : [];
  };
  const crashAs = (file, dir, extra) => opinionOf(spawnHook(file, payload(extra), dir, ['--import', CRASH_PRELOAD]));
  const setConfig = (dir, cfg) => fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify(cfg));

  test('the three kernel stop gates are covered', () => {
    assert.deepEqual(stopGates.map(([, h]) => h.id).sort(), ['stop-verify', 'strike-check', 'subagent-firewall']);
  });

  for (const [file, hook] of stopGates) {
    for (const [label, cause, stdin, nodeArgs] of CAUSES) {
      test(`${hook.script}: ${RUNS} failures in a row (${label}) alternate block and pass, never two blocks together`, () => {
        const dir = project();
        const seen = [];
        for (let i = 0; i < RUNS; i += 1) seen.push(opinionOf(spawnHook(file, stdin, dir, nodeArgs)));
        assert.deepEqual(seen, Array.from({ length: RUNS }, (_, i) => (i % 2 === 0 ? 'block' : 'none')));
        const recorded = metricsOf(dir, hook.id);
        assert.equal(recorded.length, RUNS, 'every failure is recorded, blocked or passed');
        assert.deepEqual(recorded.map((e) => e.outcome), Array.from({ length: RUNS }, (_, i) => (i % 2 === 0 ? 'blocked-once' : 'passed')));
        assert.ok(recorded.every((e) => e.cause === cause));
      });
    }

    test(`${hook.script}: the two causes share one bound, so mixing them never blocks twice in a row either`, () => {
      const dir = project();
      const seen = [];
      for (let i = 0; i < RUNS; i += 1) { const [, , stdin, nodeArgs] = CAUSES[(i >> 1) % 2 === 0 ? i % 2 : 1 - (i % 2)]; seen.push(opinionOf(spawnHook(file, stdin, dir, nodeArgs))); }
      // An unreadable payload names no session and has its own marker, so the bound for mixed
      // causes is two blocks in a row, never three.
      for (let i = 2; i < seen.length; i += 1) assert.ok(!(seen[i] === 'block' && seen[i - 1] === 'block' && seen[i - 2] === 'block'), `three blocks in a row at ${i}: ${seen.join(',')}`);
      assert.equal(seen.filter((o) => o === 'block').length, RUNS / 2);
      const whys = metricsOf(dir, hook.id).filter((e) => e.outcome === 'passed').map((e) => e.why);
      assert.deepEqual([...new Set(whys)], ['already-blocked']);
    });

    test(`${hook.script}: a crash on a continuation the runtime marks stop_hook_active never blocks`, () => {
      const dir = project();
      for (let i = 0; i < 6; i += 1) assertNoOpinion(spawnHook(file, payload({ stop_hook_active: true }), dir, ['--import', CRASH_PRELOAD]), `${hook.script} run ${i}`);
      assert.deepEqual(markersIn(dir), [], 'no marker is left behind');
    });

    test(`${hook.script}: when the marker cannot be created the gate passes every time`, () => {
      const dir = project();
      const scratch = path.join(dir, '.emberdoor', 'scratch');
      fs.rmSync(scratch, { recursive: true, force: true });
      fs.writeFileSync(scratch, 'a file where the directory should be');
      for (const [label, , stdin, nodeArgs] of CAUSES) {
        for (let i = 0; i < 4; i += 1) assertNoOpinion(spawnHook(file, stdin, dir, nodeArgs), `${hook.script}, ${label}, run ${i}`);
      }
      assert.ok(metricsOf(dir, hook.id).every((e) => e.outcome === 'passed'));
    });

    test(`${hook.script}: a project that never ran emberdoor init is not blocked, and nothing is written in it`, () => {
      const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-policy-bare-')));
      tmpRoots.push(dir);
      fs.mkdirSync(path.join(dir, '.git'));
      for (const [label, , stdin, nodeArgs] of CAUSES) assertNoOpinion(spawnHook(file, stdin, dir, nodeArgs), `${hook.script}, ${label}`);
      assert.deepEqual(fs.readdirSync(dir), ['.git']);
    });

    test(`${hook.script}: switched off, a failure gives no opinion`, () => {
      const dir = project();
      setConfig(dir, { enforcement: 'off', verifyOnStop: false, lateralStrike: 'off', lateral: { enabled: false } });
      for (const [label, , stdin, nodeArgs] of CAUSES) assertNoOpinion(spawnHook(file, stdin, dir, nodeArgs), `${hook.script}, ${label}`);
      assert.deepEqual(metricsOf(dir, hook.id), []);
    });
  }

  for (const [file, hook] of stopGates) {
    test(`${hook.script}: two sessions failing in turn do not take each other's pass (#247)`, () => {
      const dir = project();
      const a = { session_id: 'session-a' };
      const b = { session_id: 'session-b' };
      // A blocks, B fails in between, A's continuation fails again: A must pass, not block twice.
      assert.deepEqual([crashAs(file, dir, a), crashAs(file, dir, b), crashAs(file, dir, a), crashAs(file, dir, b)],
        ['block', 'block', 'none', 'none']);
      // And for eight more rounds each session alternates on its own, whatever the other does.
      const seen = { a: [], b: [] };
      for (let i = 0; i < 8; i += 1) { seen.a.push(crashAs(file, dir, a)); seen.b.push(crashAs(file, dir, b)); seen.b.push(crashAs(file, dir, b)); }
      assert.deepEqual(seen.a, ['block', 'none', 'block', 'none', 'block', 'none', 'block', 'none']);
      assert.deepEqual(seen.b, Array.from({ length: 16 }, (_, i) => (i % 2 === 0 ? 'block' : 'none')));
    });

    test(`${hook.script}: two subagents the runtime names, in one session, have a marker each`, () => {
      const dir = project();
      const one = { session_id: 'session-a', agent_id: 'agent-1' };
      const two = { session_id: 'session-a', agent_id: 'agent-2' };
      assert.deepEqual([crashAs(file, dir, one), crashAs(file, dir, two), crashAs(file, dir, one), crashAs(file, dir, two)],
        ['block', 'block', 'none', 'none']);
    });

    test(`${hook.script}: a session id that is not a plain name cannot place the marker elsewhere`, () => {
      const dir = project();
      const odd = { session_id: '../../../outside/of scratch\\x', agent_id: '..' };
      assert.equal(crashAs(file, dir, odd), 'block');
      const markers = markersIn(dir);
      assert.equal(markers.length, 1);
      assert.match(markers[0], new RegExp(`^stop-gate-${hook.id}\\.h[0-9a-f]{32}\\.h[0-9a-f]{32}\\.blocked$`));
      assert.ok(!fs.existsSync(path.join(dir, 'outside')) && !fs.existsSync(path.join(dir, '..', 'outside')));
      assert.equal(crashAs(file, dir, odd), 'none');
      assert.deepEqual(markersIn(dir), []);
    });

    test(`${hook.script}: a marker left by a block whose continuation never came back is recorded as stale`, () => {
      const dir = project();
      assert.equal(crashAs(file, dir, { session_id: 'session-a' }), 'block');
      const marker = path.join(dir, '.emberdoor', 'scratch', markersIn(dir)[0]);
      const old = new Date(Date.now() - 60 * 60 * 1000);
      fs.utimesSync(marker, old, old);
      assert.equal(crashAs(file, dir, { session_id: 'session-a' }), 'none');
      assert.deepEqual(metricsOf(dir, hook.id).map((e) => [e.outcome, e.why ?? null]), [['blocked-once', null], ['passed', 'stale-marker']]);
    });
  }

  test('stop-verify: a transcript it cannot read is recorded as could-not-measure, and still gives no opinion', () => {
    const [file] = stopGates.find(([, h]) => h.id === 'stop-verify');
    const dir = project();
    const stdin = JSON.stringify({ cwd: dir, hook_event_name: 'Stop', session_id: 'session-a', last_assistant_message: 'All tests pass and the work is complete.', transcript_path: path.join(dir, 'no-such-transcript.jsonl') });
    assertNoOpinion(spawnHook(file, stdin, dir), 'stop-verify without a transcript');
    assert.deepEqual(metricsOf(dir, 'verify-before-claiming').map((e) => e.note), ['the transcript could not be read']);
    // Switched off, nothing is recorded.
    const off = project();
    setConfig(off, { enforcement: 'off' });
    assertNoOpinion(spawnHook(file, stdin.split(dir).join(off), off), 'stop-verify switched off');
    assert.deepEqual(metricsOf(off, 'verify-before-claiming'), []);
  });

  test('the reason of a block says where to look', () => {
    const [file] = stopGates.find(([, h]) => h.id === 'stop-verify');
    const r = spawnHook(file, 'not json', project());
    assert.match(JSON.parse(r.stdout).reason, /emberdoor gates report/);
    assert.match(JSON.parse(r.stdout).reason, /gate_could_not_measure/);
  });

  test('strike-check in warn mode cannot block, so its failure does not block either', () => {
    const [file] = stopGates.find(([, h]) => h.id === 'strike-check');
    const dir = project();
    setConfig(dir, { enforcement: 'gate', lateral: { enabled: true }, lateralStrike: 'warn' });
    for (const [label, , stdin, nodeArgs] of CAUSES) assertNoOpinion(spawnHook(file, stdin, dir, nodeArgs), label);
  });
});
