/**
 * M95 compatibility preflight, the pure part: the runtime-support data, reading the running
 * Claude Code version, and the state of each protection on it (REQ-ECCX-032, REQ-EXT-006).
 * The CLI, SessionStart and gate behaviour are in preflight-cli.test.mjs.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseVersion, compareVersions, versionFromAgentEnv, claudeVersionFromPath, detectClaudeCodeVersion, planVersionCommand,
} from '../lib/runtime-version.mjs';
import {
  RUNTIME_SUPPORT_FILE, loadRuntimeSupport, evaluatePreflight, runPreflight, doctorPreflightChecks, sessionPreflightMessage, runtimeBlockReason,
} from '../lib/preflight.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const data = loadRuntimeSupport();
const on = { enforcement: 'gate', runtime: { unsupported: 'warn' } };
const evalAt = (version, cfg = on) => evaluatePreflight({ detection: version ? { version, source: 'env' } : { version: null, source: null, reason: 'AI_AGENT is not set and `claude --version` failed (ENOENT)' }, cfg, data });
const state = (r, id) => r.rows.find((x) => x.id === id).state;

test('the project is passed on, so that its own claude is not started', () => {
  let asked;
  runPreflight({ cfg: on, root: '/a/project', env: {}, detect: (o) => { asked = o; return { version: null, source: null, reason: 'x' }; } });
  assert.equal(asked.avoid, '/a/project');
});

describe('runtime-support data', () => {
  test('lives inside the plugin, so an installed copy can read it', () => {
    assert.equal(path.relative(path.join(REPO, 'plugins', 'emberdoor-core'), RUNTIME_SUPPORT_FILE).split(path.sep).join('/'), 'data/runtime-support.json');
  });

  test('every row has an id, a version floor, a known evidence kind and a known flag', () => {
    assert.ok(data.protections.length >= 3);
    for (const p of data.protections) {
      assert.match(p.id, /^[a-z][a-z0-9-]+$/);
      assert.ok(parseVersion(p.floor), `${p.id}: floor ${p.floor}`);
      assert.ok(['traced', 'documented', 'measured'].includes(p.evidence), `${p.id}: evidence ${p.evidence}`);
      assert.equal(p.enabledBy, 'enforcement');
      for (const k of ['feature', 'title', 'plain', 'below', 'source']) assert.ok(typeof p[k] === 'string' && p[k].length > 10, `${p.id}.${k}`);
    }
  });

  test('every floor is the one AUTHORING.md states, next to the feature it guards', () => {
    const authoring = fs.readFileSync(path.join(REPO, 'AUTHORING.md'), 'utf8').replace(/\s+/g, ' ');
    const floor = (id) => data.protections.find((p) => p.id === id).floor;
    assert.equal(floor('skill-shell-command'), '2.1.332');
    assert.match(authoring, /A runtime older than 2\.1\.332 runs injected commands with no hook/);
    assert.equal(floor('gate-failure-deny'), '2.1.295');
    assert.match(authoring, /`onFailure: "block"` \(docs: 2\.1\.295\+\)/);
    assert.equal(floor('headless-ask'), '2.1.337');
    assert.match(authoring, /\*\*`ask` in headless mode\*\* \(measured on Claude Code 2\.1\.337/);
  });

  test('only a single measurement is "measured": a documented or traced floor is a real floor', () => {
    const kinds = Object.fromEntries(data.protections.map((p) => [p.id, p.evidence]));
    assert.deepEqual(kinds, { 'gate-failure-deny': 'documented', 'skill-shell-command': 'traced', 'headless-ask': 'measured' });
  });

  test('a malformed data file is an error, never an empty list of protections', () => {
    assert.throws(() => loadRuntimeSupport(path.join(HERE, 'no-such-file.json')), /runtime-support/);
    assert.throws(() => loadRuntimeSupport(path.join(REPO, 'package-does-not-exist.json')), /runtime-support/);
  });

  test('the compatibility page lists every checked version, and no other', () => {
    const page = fs.readFileSync(path.join(REPO, 'site', 'src', 'content', 'docs', 'en', 'reference', 'compatibility.md'), 'utf8');
    const section = page.split('### Versions that were checked')[1].split('\n## ')[0];
    const listed = [...new Set([...section.matchAll(/^\| (\d+\.\d+\.\d+) \|/gm)].map((m) => m[1]))].sort(compareVersions);
    assert.deepEqual(listed, [...data.checked].sort(compareVersions));
  });
});

describe('reading the Claude Code version', () => {
  test('versions compare as numeric triples, not as text', () => {
    assert.deepEqual(parseVersion('2.1.332'), [2, 1, 332]);
    assert.deepEqual(parseVersion('2.1.339 (Claude Code)'), [2, 1, 339]);
    assert.equal(parseVersion('claude'), null);
    assert.equal(parseVersion(''), null);
    assert.equal(parseVersion(undefined), null);
    assert.equal(compareVersions('2.1.99', '2.1.332'), -1);
    assert.equal(compareVersions('2.1.332', '2.1.332'), 0);
    assert.equal(compareVersions('2.10.0', '2.9.400'), 1);
    assert.equal(compareVersions('3.0.0', '2.1.332'), 1);
  });

  test('AI_AGENT carries the version in the form measured on 2.1.339', () => {
    assert.equal(versionFromAgentEnv('claude-code_2-1-339_harness'), '2.1.339');
    assert.equal(versionFromAgentEnv('claude-code_2-1-339_agent'), '2.1.339');
    assert.equal(versionFromAgentEnv('claude-code_2-1-339'), '2.1.339');
    for (const bad of ['', undefined, 'cursor_1-2-3', 'claude-code', 'claude-code_latest_harness', 'claude-code_2-1_harness', 'xclaude-code_2-1-339_harness']) {
      assert.equal(versionFromAgentEnv(bad), null, String(bad));
    }
  });

  test('the environment wins and no subprocess is started', () => {
    let ran = 0;
    const d = detectClaudeCodeVersion({ env: { AI_AGENT: 'claude-code_2-1-330_harness' }, runPath: () => { ran += 1; return { version: '9.9.9' }; } });
    assert.deepEqual({ version: d.version, source: d.source }, { version: '2.1.330', source: 'env' });
    assert.equal(ran, 0);
  });

  test('without AI_AGENT it asks the `claude` on PATH and says that is what it asked', () => {
    const d = detectClaudeCodeVersion({ env: {}, runPath: () => ({ version: '2.1.300' }) });
    assert.deepEqual({ version: d.version, source: d.source }, { version: '2.1.300', source: 'path' });
  });

  test('an AI_AGENT that names another tool is not a Claude Code version', () => {
    const d = detectClaudeCodeVersion({ env: { AI_AGENT: 'other-agent_9-9-9' }, runPath: () => ({ reason: '`claude --version` failed (ENOENT)' }) });
    assert.equal(d.version, null);
    assert.equal(d.source, null);
    assert.match(d.reason, /AI_AGENT/);
    assert.match(d.reason, /ENOENT/);
  });

  test('neither source: could-not-measure with the reason, never a guessed version', () => {
    const d = detectClaudeCodeVersion({ env: {}, runPath: () => ({ reason: '`claude --version` failed (ENOENT)' }) });
    assert.equal(d.version, null);
    assert.match(d.reason, /AI_AGENT is not set/);
  });

  test('a caller can forbid the subprocess', () => {
    let ran = 0;
    const d = detectClaudeCodeVersion({ env: {}, allowSubprocess: false, runPath: () => { ran += 1; return { version: '2.1.339' }; } });
    assert.equal(d.version, null);
    assert.equal(ran, 0);
  });

  test('`claude --version` gets a 3 s budget, and a timeout, a non-zero exit or unparsable output is a reason', () => {
    const seen = [];
    const found = { env: { PATH: '/opt/tools' }, platform: 'linux', exists: (f) => f === '/opt/tools/claude' };
    const spawn = (out) => (cmd, args, opts) => { seen.push({ cmd, args, opts }); return out; };
    assert.deepEqual(claudeVersionFromPath({ ...found, spawn: spawn({ status: 0, stdout: '2.1.339 (Claude Code)\n' }) }), { version: '2.1.339' });
    assert.equal(seen[0].cmd, '/opt/tools/claude');
    assert.deepEqual(seen[0].args, ['--version']);
    assert.equal(seen[0].opts.timeout, 3000);
    assert.match(claudeVersionFromPath({ ...found, spawn: spawn({ error: Object.assign(new Error('spawnSync claude ETIMEDOUT'), { code: 'ETIMEDOUT' }) }) }).reason, /ETIMEDOUT/);
    assert.match(claudeVersionFromPath({ ...found, spawn: spawn({ error: Object.assign(new Error('x'), { code: 'ENOENT' }) }) }).reason, /ENOENT/);
    assert.match(claudeVersionFromPath({ ...found, spawn: spawn({ status: 1, stdout: '' }) }).reason, /exit 1/);
    assert.match(claudeVersionFromPath({ ...found, spawn: spawn({ status: 0, stdout: 'hello\n' }) }).reason, /no version/);
    assert.match(claudeVersionFromPath({ ...found, spawn: () => { throw new Error('boom'); } }).reason, /boom/);
  });

  test('on Windows the command is resolved on Path, a .cmd shim goes through cmd.exe, and a missing one is ENOENT', () => {
    const env = { Path: 'C:\\tools;C:\\npm', ComSpec: 'C:\\Windows\\System32\\cmd.exe' };
    const exe = planVersionCommand({ platform: 'win32', env, exists: (f) => f === 'C:\\tools\\claude.EXE' });
    assert.deepEqual({ command: exe.command, args: exe.args }, { command: 'C:\\tools\\claude.EXE', args: ['--version'] });
    const shim = planVersionCommand({ platform: 'win32', env, exists: (f) => f === 'C:\\npm\\claude.CMD' });
    assert.equal(shim.command, 'C:\\Windows\\System32\\cmd.exe');
    assert.deepEqual(shim.args, ['/d', '/v:off', '/s', '/c', '""C:\\npm\\claude.CMD" "--version""']);
    assert.equal(shim.options.windowsVerbatimArguments, true);
    assert.throws(() => planVersionCommand({ platform: 'win32', env, exists: () => false }), (e) => e.code === 'ENOENT');
    assert.match(claudeVersionFromPath({ env, platform: 'win32', exists: () => false, spawn: () => { throw new Error('must not spawn'); } }).reason, /not found/);
  });
});

describe('the state of each protection on a version', () => {
  test('at or above every floor: all active', () => {
    const r = evalAt('2.1.337');
    assert.deepEqual(r.rows.map((x) => x.state), ['active', 'active', 'active']);
  });

  test('below the PreSkillShellCommand floor that protection is inactive', () => {
    const r = evalAt('2.1.331');
    assert.equal(state(r, 'skill-shell-command'), 'inactive');
    assert.equal(state(r, 'gate-failure-deny'), 'active');
  });

  test('below the onFailure floor two protections are inactive', () => {
    const r = evalAt('2.1.294');
    assert.equal(state(r, 'skill-shell-command'), 'inactive');
    assert.equal(state(r, 'gate-failure-deny'), 'inactive');
  });

  test('below a single measurement the state is could-not-measure, never inactive and never active', () => {
    for (const v of ['2.1.332', '2.1.336', '2.1.200']) assert.equal(state(evalAt(v), 'headless-ask'), 'cnm', v);
    assert.equal(state(evalAt('2.1.337'), 'headless-ask'), 'active');
  });

  test('an unknown version makes every enabled protection could-not-measure', () => {
    assert.deepEqual(evalAt(null).rows.map((x) => x.state), ['cnm', 'cnm', 'cnm']);
  });

  test('a protection whose own flag is off is "off", on any version and on none', () => {
    for (const v of ['2.1.200', '2.1.339', null]) {
      assert.deepEqual(evalAt(v, { enforcement: 'off' }).rows.map((x) => x.state), ['off', 'off', 'off'], String(v));
    }
  });

  test('enforcement "warn" does not switch a protection off (fact-0009)', () => {
    assert.equal(state(evalAt('2.1.330', { enforcement: 'warn' }), 'skill-shell-command'), 'inactive');
  });

  test('a missing configuration counts as the defaults: enabled', () => {
    assert.equal(state(evaluatePreflight({ detection: { version: '2.1.330', source: 'env' }, cfg: undefined, data }), 'skill-shell-command'), 'inactive');
  });

  test('a version newer than any checked is flagged, and older or equal is not', () => {
    const newest = [...data.checked].sort(compareVersions).pop();
    assert.equal(evalAt(newest).newer, false);
    assert.equal(evalAt('2.1.999').newer, true);
    assert.equal(evalAt(null).newer, false);
  });
});

describe('what doctor prints', () => {
  const lines = (r) => doctorPreflightChecks(r);
  const tally = (r) => lines(r).reduce((t, c) => ({ ...t, [c.status]: (t[c.status] || 0) + 1 }), {});

  test('all active: the version line and one ok line per protection, nothing else', () => {
    const out = lines(evalAt('2.1.337'));
    assert.deepEqual(tally(evalAt('2.1.337')), { ok: 4 });
    assert.match(out[0].label, /^Claude Code 2\.1\.337 /);
    assert.match(out[0].label, /AI_AGENT/);
    for (const c of out.slice(1)) assert.match(c.label, /^protection active: /);
  });

  test('the version read from PATH says it may differ from a running session', () => {
    const r = evaluatePreflight({ detection: { version: '2.1.337', source: 'path' }, cfg: on, data });
    assert.match(lines(r)[0].label, /`claude` on PATH/);
  });

  test('an inactive protection is a FAIL that names the version, the floor and the fix', () => {
    const fail = lines(evalAt('2.1.330')).filter((c) => c.status === 'fail');
    assert.equal(fail.length, 1);
    assert.match(fail[0].label, /^protection INACTIVE on Claude Code 2\.1\.330: .*skill.*guard-bash/);
    assert.match(fail[0].detail, /2\.1\.332 or later/);
    assert.match(fail[0].detail, /[Uu]pgrade Claude Code/);
  });

  test('an unmeasured protection is CNM, with the version it was measured on', () => {
    const cnm = lines(evalAt('2.1.335')).filter((c) => c.status === 'cnm');
    assert.equal(cnm.length, 1);
    assert.match(cnm[0].label, /^protection could-not-measure on Claude Code 2\.1\.335: /);
    assert.match(cnm[0].detail, /measured on 2\.1\.337 only/);
  });

  test('an unknown version: CNM for the version and for every protection, and no ok line', () => {
    const out = lines(evalAt(null));
    assert.deepEqual(tally(evalAt(null)), { cnm: 4 });
    assert.match(out[0].label, /^Claude Code version: could-not-measure/);
    assert.match(out[0].label, /ENOENT/);
    assert.doesNotMatch(out.map((c) => c.label).join('\n'), /active/);
  });

  test('a protection that is off is a note, never a failure', () => {
    assert.deepEqual(tally(evalAt('2.1.200', { enforcement: 'off' })), { ok: 1, note: 3 });
    assert.match(lines(evalAt('2.1.200', { enforcement: 'off' }))[1].label, /^protection off by configuration: .*enforcement is "off"/);
  });

  test('a version newer than any checked adds a note, not a failure', () => {
    const out = lines(evalAt('2.1.999'));
    assert.equal(out.filter((c) => c.status === 'note').length, 1);
    assert.match(out.at(-1).label, /newer than the newest version Emberdoor was checked on/);
  });
});

describe('what the session is told', () => {
  test('nothing when every enabled protection is active', () => {
    assert.equal(sessionPreflightMessage(evalAt('2.1.337')), null);
    assert.equal(sessionPreflightMessage(evalAt('2.1.999')), null);
  });

  test('nothing when the protections are switched off: there is nothing to be unsure about', () => {
    assert.equal(sessionPreflightMessage(evalAt('2.1.200', { enforcement: 'off' })), null);
    assert.equal(sessionPreflightMessage(evalAt(null, { enforcement: 'off' })), null);
  });

  test('an inactive protection: the version, what is not checked, and to upgrade', () => {
    const msg = sessionPreflightMessage(evalAt('2.1.330'));
    assert.match(msg, /Claude Code 2\.1\.330/);
    assert.match(msg, /NOT ACTIVE: commands that a skill injects/);
    assert.match(msg, /2\.1\.332 or later/);
    assert.match(msg, /claude update/);
    assert.doesNotMatch(msg, /all protections active/i);
  });

  test('an unknown version never reads as protected', () => {
    const msg = sessionPreflightMessage(evalAt(null));
    assert.match(msg, /could not read the Claude Code version/);
    assert.match(msg, /cannot confirm/);
    assert.match(msg, /emberdoor doctor/);
    assert.doesNotMatch(msg, /\bactive\b(?! on)/);
  });

  test('an unmeasured protection is named as not measured, not as inactive', () => {
    const msg = sessionPreflightMessage(evalAt('2.1.335'));
    assert.match(msg, /NOT MEASURED on 2\.1\.335/);
    assert.doesNotMatch(msg, /NOT ACTIVE/);
  });

  test('at "block" the message says calls are denied', () => {
    assert.match(sessionPreflightMessage(evalAt('2.1.330', { enforcement: 'gate', runtime: { unsupported: 'block' } })), /are denied until/);
    assert.doesNotMatch(sessionPreflightMessage(evalAt('2.1.330')), /are denied until/);
  });
});

describe('the block reason', () => {
  const block = { enforcement: 'gate', runtime: { unsupported: 'block' } };
  test('none at "warn", whatever the version', () => {
    for (const v of ['2.1.200', '2.1.339', null]) assert.equal(runtimeBlockReason(evalAt(v)), null);
  });
  test('none at "block" when every enabled protection is active, or only unmeasured', () => {
    assert.equal(runtimeBlockReason(evalAt('2.1.337', block)), null);
    assert.equal(runtimeBlockReason(evalAt('2.1.335', block)), null);
  });
  test('none when enforcement is off: the gates themselves are off', () => {
    assert.equal(runtimeBlockReason(evalAt('2.1.200', { enforcement: 'off', runtime: { unsupported: 'block' } })), null);
  });
  test('an inactive protection: names the version, the protection and the upgrade, not the switch', () => {
    const reason = runtimeBlockReason(evalAt('2.1.330', block));
    assert.match(reason, /Claude Code 2\.1\.330/);
    assert.match(reason, /commands that a skill injects/);
    assert.match(reason, /[Uu]pgrade Claude Code to 2\.1\.332 or later/);
    assert.doesNotMatch(reason, /"warn"|unsupported": |enforcement/);
  });
  test('an unknown version blocks too: fail closed', () => {
    assert.match(runtimeBlockReason(evalAt(null, block)), /could not read the Claude Code version/);
  });
  test('"warn" under enforcement "warn" is still no block, and "block" under "warn" still blocks (fact-0009)', () => {
    assert.match(runtimeBlockReason(evalAt('2.1.330', { enforcement: 'warn', runtime: { unsupported: 'block' } })), /2\.1\.330/);
  });
});
