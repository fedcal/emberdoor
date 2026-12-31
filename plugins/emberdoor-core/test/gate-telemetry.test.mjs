/**
 * M100 · Gate telemetry: every gate event is joinable (REQ-BENCH-E-001) and every hook records
 * how long it ran (REQ-BENCH-P-001). Each hook is spawned as a real process; the metrics log is
 * the only thing read back.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORE = path.join(HERE, '..');
const HOOKS = path.join(CORE, 'hooks');
const PROFILES = path.join(CORE, 'profiles');
const SESSION = 'sess-0001';
const TOOL_USE = 'toolu_01TEST';
const AGENT = 'reviewer-agent-id';
const SECRET_FREE_COMMAND = 'rm -rf build-output-never-logged';

// A folder of this process only. The file had one name for every run on the machine, so the end of one
// run removed it under another, and stop-verify says nothing about a transcript it cannot read.
const TRANSCRIPTS = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-telemetry-transcript-'));
const EMPTY_TRANSCRIPT = path.join(TRANSCRIPTS, 'empty.jsonl');
fs.writeFileSync(EMPTY_TRANSCRIPT, '');
const roots = [TRANSCRIPTS];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function project(cfg = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-telemetry-')));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.emberdoor'));
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  return root;
}

function run(hook, root, input) {
  const env = { ...process.env, EMBERDOOR_PROFILES_DIR: PROFILES };
  delete env.EMBERDOOR_PROJECT_DIR;
  delete env.CLAUDE_PROJECT_DIR;
  const r = spawnSync('node', [path.join(HOOKS, hook)], {
    input: JSON.stringify({ cwd: root, session_id: SESSION, agent_type: AGENT, tool_use_id: TOOL_USE, ...input }),
    encoding: 'utf8', cwd: root, env,
  });
  assert.equal(r.error, undefined);
  return r;
}

/** The metrics log: gate and other events, then `hook_timing` lines (their own file since review F15). */
function events(root) {
  return ['events.jsonl', 'timings.jsonl'].flatMap((name) => {
    const file = path.join(root, '.emberdoor', 'metrics', name);
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  });
}

const pre = (tool, tool_input) => ({ hook_event_name: 'PreToolUse', tool_name: tool, tool_input });

/** One invocation per built-in gate that can be fired from a process with no other setup. */
const FIRES = [
  ['rm-recursive-force', 'guard-bash.mjs', pre('Bash', { command: SECRET_FREE_COMMAND })],
  ['git-push-force', 'guard-bash.mjs', pre('Bash', { command: 'git push --force origin main' })],
  ['db-drop', 'guard-bash.mjs', pre('Bash', { command: 'psql -c "DROP TABLE users"' })],
  ['emberdoor-config-write', 'guard-bash.mjs', pre('Bash', { command: 'echo {} > .emberdoor/config.json' })],
  ['protected-path', 'guard-bash.mjs', pre('Bash', { command: 'echo x > package-lock.json' })],
  ['secret:*', 'guard-write.mjs', pre('Write', { file_path: 'a.js', content: `const k = "${['AKIA', 'Z7QX4M2N8P5R3T6V'].join('')}";` })],
  ['hooks-off', 'guard-write.mjs', pre('Write', { file_path: '.claude/settings.local.json', content: '{"disableAllHooks": true}' })],
  ['emberdoor-config', 'guard-write.mjs', pre('Write', { file_path: '.emberdoor/config.json', content: '{}' })],
  ['protected-path', 'guard-write.mjs', pre('Write', { file_path: 'yarn.lock', content: 'x' })],
  ['connector', 'connector-gate.mjs', pre('mcp__acme__send_invoice', { to: 'x' })],
  ['verify-before-claiming', 'stop-verify.mjs', {
    hook_event_name: 'Stop', last_assistant_message: 'All tests pass and the build is green.', transcript_path: EMPTY_TRANSCRIPT,
  }],
];

describe('REQ-BENCH-E-001: gate events are joinable', () => {
  for (const [gate, hook, input] of FIRES) {
    test(`${hook} · ${gate}: session, agentType, toolUseId, rulesetVersion, enforcement are non-empty`, () => {
      const root = project();
      run(hook, root, input);
      const gateEvents = events(root).filter((e) => /^gate_/.test(e.kind));
      assert.ok(gateEvents.length >= 1, `${gate} wrote no gate event`);
      for (const e of gateEvents) {
        for (const key of ['session', 'agentType', 'toolUseId', 'rulesetVersion', 'enforcement']) {
          assert.ok(typeof e[key] === 'string' && e[key], `${gate}: ${key} is empty`);
        }
        assert.match(e.rulesetVersion, /^emberdoor-core@\d+\.\d+\.\d+/);
        assert.ok(['gate', 'warn', 'off'].includes(e.enforcement));
      }
      if (hook !== 'stop-verify.mjs') {
        const [e] = gateEvents;
        assert.equal(e.session, SESSION);
        assert.equal(e.agentType, AGENT);
        assert.equal(e.toolUseId, TOOL_USE);
      }
    });
  }

  test('a payload with no agent_type is the main agent, and no id is the literal "none"', () => {
    const root = project();
    run('guard-bash.mjs', root, { ...pre('Bash', { command: SECRET_FREE_COMMAND }), agent_type: undefined, tool_use_id: undefined });
    const [e] = events(root).filter((x) => x.kind === 'gate_blocked');
    assert.equal(e.agentType, 'main');
    assert.equal(e.toolUseId, 'none');
  });
});

describe('REQ-BENCH-P-001: hooks time themselves', () => {
  test('after one guard-bash run the log holds one hook_timing event with a numeric duration_ms and no command or path', () => {
    const root = project();
    run('guard-bash.mjs', root, pre('Bash', { command: 'ls -la /secret/path/never-logged' }));
    const timing = events(root).filter((e) => e.kind === 'hook_timing');
    assert.equal(timing.length, 1);
    const [t] = timing;
    assert.equal(typeof t.duration_ms, 'number');
    assert.ok(t.duration_ms > 0 && Number.isFinite(t.duration_ms));
    assert.deepEqual(Object.keys(t).sort(), ['duration_ms', 'event', 'exit', 'hook', 'kind', 'tool', 'ts']);
    assert.equal(t.hook, 'guard-bash');
    assert.equal(t.tool, 'Bash');
    const raw = JSON.stringify(t);
    assert.ok(!raw.includes('never-logged') && !raw.includes('ls -la') && !raw.includes(root));
  });

  test('a blocking run is timed too, with its exit code', () => {
    const root = project();
    run('guard-bash.mjs', root, pre('Bash', { command: SECRET_FREE_COMMAND }));
    const [t] = events(root).filter((e) => e.kind === 'hook_timing');
    assert.equal(t.exit, 2);
  });

  test('hookTiming:false writes none, and a project that never ran init writes none', () => {
    const off = project({ hookTiming: false });
    run('guard-bash.mjs', off, pre('Bash', { command: 'ls' }));
    assert.equal(events(off).filter((e) => e.kind === 'hook_timing').length, 0);
    const bare = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-telemetry-bare-')));
    roots.push(bare);
    fs.mkdirSync(path.join(bare, '.git'));
    run('guard-bash.mjs', bare, pre('Bash', { command: 'ls' }));
    assert.equal(fs.existsSync(path.join(bare, '.emberdoor')), false);
  });

  test('every hook script registered in hooks.json imports lib/emberdoor.mjs, so each one is timed', () => {
    const registered = new Set(JSON.stringify(JSON.parse(fs.readFileSync(path.join(HOOKS, 'hooks.json'), 'utf8')))
      .match(/hooks\/([\w-]+\.mjs)/g).map((m) => m.slice('hooks/'.length)));
    assert.ok(registered.size >= 10);
    for (const file of registered) {
      assert.match(fs.readFileSync(path.join(HOOKS, file), 'utf8'), /from '\.\.\/lib\/emberdoor\.mjs'/, file);
    }
  });
});

describe('REQ-BENCH-E-001: the remaining gate paths', () => {
  const GROWTH = path.join(CORE, '..', 'emberdoor-growth', 'hooks', 'guard-claims.mjs');
  const spawn = (script, root, payload, input = JSON.stringify({ cwd: root, ...payload })) => spawnSync('node', [script], {
    input, encoding: 'utf8', cwd: root, env: { ...process.env, EMBERDOOR_PROFILES_DIR: PROFILES },
  });
  const assertJoinable = (root, gate) => {
    const e = events(root).filter((x) => x.kind.startsWith('gate_') && x.gate === gate);
    assert.ok(e.length >= 1, `${gate} wrote no gate event`);
    for (const key of ['session', 'agentType', 'toolUseId', 'rulesetVersion', 'enforcement']) assert.ok(e[0][key], `${gate}: ${key}`);
    return e[0];
  };

  test('read-before-write', () => {
    const root = project();
    fs.writeFileSync(path.join(root, 'old.js'), 'a\n');
    run('guard-write.mjs', root, pre('Write', { file_path: 'old.js', content: 'b\n' }));
    assertJoinable(root, 'read-before-write');
  });

  test('unreadable-input', () => {
    const root = project();
    spawn(path.join(HOOKS, 'guard-bash.mjs'), root, null, 'not json');
    assertJoinable(root, 'unreadable-input');
  });

  test('command-too-long', () => {
    const root = project();
    run('guard-bash.mjs', root, pre('Bash', { command: `echo ${'a'.repeat(100_001)}` }));
    assertJoinable(root, 'command-too-long');
  });

  test('growth-claim-substantiation carries the keys and the growth hook is timed', () => {
    const root = project();
    spawn(GROWTH, root, {
      session_id: SESSION, agent_type: AGENT, tool_use_id: TOOL_USE, hook_event_name: 'PreToolUse',
      tool_name: 'Write', tool_input: { file_path: 'growth/landing.md', content: 'Trusted by Acme' },
    });
    const e = assertJoinable(root, 'growth-claim-substantiation');
    assert.equal(e.session, SESSION);
    assert.match(e.rulesetVersion, /^emberdoor-growth@\d/);
    const t = events(root).filter((x) => x.kind === 'hook_timing');
    assert.equal(t.length, 1);
    assert.equal(t[0].hook, 'guard-claims');
    assert.equal(typeof t[0].duration_ms, 'number');
  });

  test('connector-approver (issue #223): the two-person rule denies and the event is joinable', () => {
    const root = project({ scale: 'enterprise' });
    const r = run('connector-gate.mjs', root, pre('mcp__acme__send_invoice', { to: 'x' }));
    assert.equal(r.status, 2);
    const e = assertJoinable(root, 'connector-approver');
    assert.equal(e.toolUseId, TOOL_USE);
  });

  test('runtime-unsupported (issue #223): a Claude Code below the floor at runtime.unsupported "block", all three PreToolUse gates', () => {
    for (const [hook, input] of [
      ['guard-bash.mjs', pre('Bash', { command: 'ls' })],
      ['guard-write.mjs', pre('Write', { file_path: 'n.txt', content: 'x' })],
      ['connector-gate.mjs', pre('mcp__acme__list_things', {})],
    ]) {
      const root = project({ runtime: { unsupported: 'block' } });
      const env = { ...process.env, EMBERDOOR_PROFILES_DIR: PROFILES, AI_AGENT: 'claude-code_2-1-330_harness' };
      const r = spawnSync('node', [path.join(HOOKS, hook)], {
        input: JSON.stringify({ cwd: root, session_id: SESSION, agent_type: AGENT, tool_use_id: TOOL_USE, ...input }), encoding: 'utf8', cwd: root, env,
      });
      assert.equal(r.status, 2, `${hook}: ${r.stderr}`);
      assertJoinable(root, 'runtime-unsupported');
    }
  });

  test('connector-approver and runtime-unsupported are recorded through the same lib recordMetric (no hook writes the log itself)', () => {
    for (const f of fs.readdirSync(HOOKS).filter((n) => n.endsWith('.mjs'))) {
      assert.doesNotMatch(fs.readFileSync(path.join(HOOKS, f), 'utf8'), /appendFileSync/, f);
    }
  });
});
