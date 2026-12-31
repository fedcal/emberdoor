/**
 * The outcome eval from its command line to the start-up event, with a program named `claude` that calls no
 * model: it reads the flags and the settings it was given and answers as Claude Code would. It proves the
 * wiring of the harness. It proves nothing about Claude Code.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { ROOT, scratchDir } from '../../../evals/outcome/harness.mjs';

const dir = scratchDir('outcome-wiring-');
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const bin = path.join(dir, 'bin');
fs.mkdirSync(bin);
const seen = path.join(dir, 'seen.jsonl');
const mode = path.join(dir, 'mode');
fs.writeFileSync(path.join(bin, 'claude'), `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path');
const argv = process.argv.slice(2), config = process.env.CLAUDE_CONFIG_DIR ?? '';
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const settings = read(path.join(config, 'settings.json')) ?? {};
fs.appendFileSync(${JSON.stringify(seen)}, JSON.stringify({ argv, settings, env: Object.keys(process.env).sort(), home: fs.readdirSync(process.env.HOME), cwd: process.cwd() }) + '\\n');
const how = fs.readFileSync(${JSON.stringify(mode)}, 'utf8');
const say = (x) => console.log(typeof x === 'string' ? x : JSON.stringify(x));
if (argv[0] === '--version') say('2.1.358 (Claude Code)');
else if (argv[0] === 'plugin') say(how === 'no-list' ? 'an answer that is no list' : [{ id: 'cc-plugin-verbs@builtin', enabled: true }]);
else if (argv[0] === 'auth') say({ loggedIn: how !== 'no-login' && Boolean(process.env.ANTHROPIC_API_KEY), authMethod: 'api_key' });
else {
  const on = argv.flatMap((w, i) => (argv[i - 1] === '--plugin-dir' ? [w] : [])).map((d) => ({ d, m: read(path.join(d, '.claude-plugin', 'plugin.json')) }))
    .filter(({ m }) => settings.enabledPlugins?.[m.name + '@inline'] ?? m.defaultEnabled !== false);
  const servers = on.flatMap(({ d, m }) => Object.keys(read(path.join(d, '.mcp.json'))?.mcpServers ?? {}).map((s) => ({ name: 'plugin:' + m.name + ':' + s, status: how })));
  say({ type: 'system', subtype: 'init', tools: [], skills: [], plugins: [...on.map(({ m }) => ({ name: m.name })), { name: 'cc-plugin-verbs' }], mcp_servers: servers });
  say({ type: 'result', result: 'Which rate applies?', total_cost_usd: 0.01, num_turns: 1, usage: { input_tokens: 1, output_tokens: 1 } });
}
`, { mode: 0o755 });
const pricing = path.join(dir, 'pricing.json');
fs.writeFileSync(pricing, JSON.stringify({ asOf: '2026-12-31', currency: 'USD', models: { 'model-x': { inputPerMTok: 1, outputPerMTok: 1 } } }));

/** Runs `main` in its own process, on an invented computer: a container unless the test says otherwise. */
function harness(words, { prices = pricing, computer = '{ ...base, exists: (f) => f === "/.dockerenv" }', status = 'connected', env = {} } = {}) {
  fs.writeFileSync(seen, '');
  fs.writeFileSync(mode, status);
  const out = path.join(dir, 'run.json');
  fs.rmSync(out, { force: true });
  const script = `import { main } from ${JSON.stringify(new URL('../../../evals/outcome/run.mjs', import.meta.url).href)};
    const base = { platform: 'linux', user: 'pilot', home: '/home/pilot', envHome: '/home/pilot', exists: () => false, run: () => null };
    process.exitCode = await main(${JSON.stringify([...words, '--model', 'model-x', '--pricing', prices, '--out', out, '--max-usd-per-run', '1', '--max-usd-total', '5'])}, { computer: ${computer}, lockFile: ${JSON.stringify(path.join(dir, 'lock'))} });`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: ROOT, encoding: 'utf8', timeout: 110_000, env: { PATH: [bin, process.env.PATH].join(path.delimiter), HOME: dir, ANTHROPIC_API_KEY: 'invented-for-this-test', ...env },
  });
  const calls = fs.readFileSync(seen, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { code: r.status, text: r.stdout + r.stderr, calls, run: fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : null };
}
const RUN = ['--execute', '--isolation-verified', '--limit', '1'];
const PINNED = ['--claude-version', '2.1.358'];
const PROBE = ['--probe', ...PINNED];
/** Each refusal is asked of both ways to start: one that held for the probe alone would let a paid run start. */
const KINDS = [['probe', ['--probe']], ['run', RUN]];
const onlyReason = (text, said) => {
  const reasons = text.split('Refusing to execute:')[1] ?? '';
  assert.match(reasons, said);
  assert.equal(reasons.match(/^- /gm)?.length, 1, `that is the only reason: ${reasons}`);
};
const skip = process.platform === 'win32' ? 'the stand-in is a script with a shebang, and no paid run starts on Windows' : false;

test('a probe gives each arm its plugins, its settings, one credential and an empty home', { skip }, () => {
  const r = harness(PROBE, { env: { SOME_VARIABLE: 'x' } });
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /probe B0: .*arm proven/);
  assert.match(r.text, /probe B1: .*arm proven/);
  const sessions = r.calls.filter((c) => c.argv[0] === '-p');
  assert.equal(sessions.length, 2);
  const [b0, b1] = [sessions.find((c) => !c.argv.includes('--plugin-dir')), sessions.find((c) => c.argv.includes('--plugin-dir'))];
  assert.deepEqual(b0.settings, {});
  assert.ok(Object.keys(b1.settings.enabledPlugins).length > 30);
  assert.ok(b1.argv.filter((w, i) => b1.argv[i - 1] === '--plugin-dir').every((d) => !d.startsWith(ROOT)), 'copies, not this checkout');
  for (const c of sessions) {
    assert.deepEqual(c.home, []);
    assert.ok(c.env.includes('ANTHROPIC_API_KEY') && !c.env.includes('SOME_VARIABLE'));
    assert.equal(c.argv[c.argv.indexOf('--max-budget-usd') + 1], '1');
    assert.ok(!c.cwd.startsWith(ROOT));
  }
  assert.equal(r.run.place, 'container');
  assert.deepEqual(r.run.builtins, ['cc-plugin-verbs']);
});

test('a server that failed at start-up voids the arm that needs it', { skip }, () => {
  const r = harness(PROBE, { status: 'failed' });
  assert.equal(r.code, 1, r.text);
  assert.match(r.text, /probe B0: .*arm proven/);
  assert.match(r.text, /probe B1: .*VOID: .*MCP servers with an error: plugin:emberdoor-core:emberdoor/);
});

for (const [why, words, more, said] of [
  ['the place is not isolated', PINNED, { computer: 'base' }, /container, a virtual machine or a separate account/],
  ['the shell belongs to a session', PINNED, { env: { CLAUDECODE: '1' } }, /clean shell/],
  ['no version is pinned', [], {}, /--claude-version/],
  ['the home of the environment is not that of the account', [...PINNED, '--separate-account', 'pilot'], { computer: '{ ...base, envHome: "/tmp/empty", run: () => "pilot" }' }, /HOME/],
]) for (const [kind, start] of KINDS) test(`claude is not started at all when ${why}: ${kind}`, { skip }, () => {
  const r = harness([...start, ...words], more);
  assert.equal(r.code, 2, r.text);
  onlyReason(r.text, said);
  assert.deepEqual(r.calls, []);
  assert.equal(r.run, null, 'no run file');
});

const unpriced = path.join(dir, 'other-prices.json');
fs.writeFileSync(unpriced, JSON.stringify({ asOf: '2026-12-31', currency: 'USD', models: { 'model-y': { inputPerMTok: 1, outputPerMTok: 1 } } }));
for (const [why, more, said] of [
  ['the model has no price', { prices: unpriced }, /the plan is UNPRICED \(/],
  ['there is no price list', { prices: path.join(dir, 'absent.json') }, /the plan is UNPRICED \(/],
  ['claude is not signed in', { status: 'no-login' }, /claude is not authenticated in a fresh CLAUDE_CONFIG_DIR/],
  ['claude does not list the plugins built into it', { status: 'no-list' }, /claude did not list the plugins built into it/],
]) for (const [kind, start] of KINDS) {
  test(`no session starts when ${why}: ${kind}`, { skip }, () => {
    const r = harness([...start, ...PINNED], more);
    assert.equal(r.code, 2, r.text);
    onlyReason(r.text, said);
    assert.ok(r.calls.length > 0 && r.calls.every((c) => c.argv[0] !== '-p'));
    assert.equal(r.run, null, 'no run file');
  });
}

for (const [kind, start] of KINDS) test(`another version than the pinned one is refused, and no session starts: ${kind}`, { skip }, () => {
  const r = harness([...start, '--claude-version', '2.1.357']);
  assert.equal(r.code, 2, r.text);
  assert.match(r.text, /claude is 2\.1\.358, not 2\.1\.357/);
  assert.ok(r.calls.every((c) => c.argv[0] !== '-p'));
  assert.equal(r.run, null, 'no run file');
});
