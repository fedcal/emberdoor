/** ROADMAP M66, REQ-ECCP-026: `emberdoor statusline`, and what `emberdoor doctor` says of the notifier. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { spawnSync } from './bounded-spawn.mjs';
import { lineOf, noticeChecks, statuslineCommand, WIDTH } from '../lib/statusline.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
const NOW = Date.parse('2026-12-31T10:00:00Z');
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const folder = () => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-status-'))); dirs.push(d); return d; };

function project({ metrics = [], enforcement = 'gate', more = {} } = {}) {
  const root = folder();
  fs.mkdirSync(path.join(root, '.emberdoor', 'metrics'), { recursive: true });
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify({ enforcement, ...more }));
  fs.writeFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), metrics.map((m) => `${JSON.stringify(m)}\n`).join(''));
  return root;
}
const eventsOf = (root) => fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const gate = (minute, name, session = 's-1') => ({ ts: new Date(NOW - minute * 60_000).toISOString(), kind: 'gate_blocked', gate: name, session, tool: 'Bash' });
const INPUT = { session_id: 's-1', context_window: { used_percentage: 71.6 }, transcript_path: '/MARKER' };
async function line(root, input = INPUT, asked = null) {
  const out = [];
  const code = await statuslineCommand([], { root, stdin: () => (typeof input === 'string' ? input : JSON.stringify(input)), out: (l) => out.push(l), now: NOW, office: async () => ({ askedCount: () => asked }) });
  assert.equal(code, 0);
  assert.equal(out.length, 1, 'one line');
  assert.ok(out[0].length <= WIDTH && !out[0].includes('\n'));
  return out[0];
}

const used = (wave, input) => ({ ts: new Date(NOW).toISOString(), kind: 'usage', session: 's-0', source: 'otel', model: 'claude-opus-5-6', wave, input });

test('a settings file that cannot be read is named, right after the gates, and the line still comes', async () => {
  const root = project();
  fs.mkdirSync(path.join(root, '.claude'));
  assert.doesNotMatch(await line(root), /not read/);
  for (const text of ['{ bad, }', '[]']) {
    fs.writeFileSync(path.join(root, '.claude', 'settings.json'), text);
    assert.match(await line(root), /^Emberdoor gates: gate \| not read: \.claude\/settings\.json \| /);
  }
});

test('budgets: how many were passed and on what basis; what nobody measured is not "within"', async () => {
  const budgets = (names) => ({ tokenBudgets: Object.fromEntries(names.map((n) => [n, { tokens: 1000 }])) });
  const said = async (names, metrics) => /budgets: [^|]*/.exec(await line(project({ metrics, more: budgets(names) })))?.[0].trim() ?? null;
  assert.equal(await said([], []), null, 'no budget is set, so there is none to speak of');
  assert.equal(await said(['w1'], []), 'budgets: not measured');
  assert.equal(await said(['w1'], [used('w1', 400)]), 'budgets: 0 of 1 passed (measured)');
  assert.equal(await said(['w1', 'w2'], [used('w1', 1400), used('w2', 10)]), 'budgets: 1 of 2 passed (measured)');
  assert.equal(await said(['w1', 'w2'], [used('w1', 1400)]), 'budgets: 1 of 2 passed (measured), 1 not measured');
});

test('budgets: a wave with only its files is an estimate, and is called one', async () => {
  const root = project({ more: { tokenBudgets: { w1: { tokens: 10 } } } });
  fs.mkdirSync(path.join(root, '.emberdoor', 'blackboard', 'w1'), { recursive: true });
  fs.writeFileSync(path.join(root, '.emberdoor', 'blackboard', 'w1', 'a.json'), 'word '.repeat(200));
  assert.match(await line(root), /budgets: 1 of 1 passed \(estimated\)/);
});

test('a gate whose name is not a name is not printed: the metrics are a file of the project', async () => {
  const said = await line(project({ metrics: [gate(1, '\u001b]0;taken\u0007\u001b[31mred')] }));
  assert.match(said, /last stop: a gate 1 min ago/);
  assert.doesNotMatch(said, /[\u0000-\u001f]|taken/);
});

test('it says the gates, who asked, the context and the last gate of this session', async () => {
  const root = project({ metrics: [gate(30, 'secrets'), gate(12, 'rm-recursive-force'), gate(1, 'curl-pipe-shell', 'another')] });
  assert.equal(await line(root, INPUT, 2), 'Emberdoor gates: gate | asked you, no news since: 2 | context: 72% rising | last stop: rm-recursive-force 12 min ago');
});

test('what is not known is said or left out, never shown as 0', async () => {
  const root = project();
  for (const input of [{}, '', 'not json', { session_id: 's-1', context_window: { used_percentage: null } }]) {
    assert.equal(await line(root, input), 'Emberdoor gates: gate | context: not measured');
  }
  assert.equal(await line(folder()), 'Emberdoor: not set up in this project');
});

test('it writes how full the context is once for each change, and only that', async () => {
  const root = project();
  await line(root);
  await line(root);
  await line(root, { ...INPUT, context_window: { used_percentage: 90 } });
  assert.deepEqual(eventsOf(root).map(({ ts: _, ...e }) => e), [72, 90].map((percent) => ({ kind: 'context_pressure', session: 's-1', percent })));
  const untouched = folder();
  await line(untouched);
  assert.deepEqual(fs.readdirSync(untouched), [], 'nothing is made in a project that does not use Emberdoor');
});

test('a part that does not fit is given up whole, the last ones first', () => {
  assert.equal(lineOf(['one', 'x'.repeat(200), 'two'], 20), 'one | two');
  assert.equal(lineOf(['y'.repeat(50)], 20).length, 20);
});

test('as a program: one line and exit 0; --help prints the setting and changes no file', () => {
  const root = project({ metrics: [gate(1, 'secrets')] });
  const home = folder();
  const run = (...args) => spawnSync(process.execPath, [CLI, 'statusline', ...args], { cwd: root, encoding: 'utf8', input: JSON.stringify(INPUT), env: { ...process.env, HOME: home, USERPROFILE: home, EMBERDOOR_PROJECT_DIR: root } });
  const shown = run();
  assert.equal(shown.status, 0, shown.stderr);
  assert.match(shown.stdout, /^Emberdoor gates: gate \| [^\n]*\n$/);
  assert.doesNotMatch(shown.stdout, /MARKER/);
  const help = run('--help');
  assert.match(help.stdout, /"statusLine"/);
  assert.deepEqual(fs.readdirSync(home), []);
});

test('doctor speaks of the notifier only in a project that asked for it', async () => {
  assert.deepEqual(await noticeChecks(project(), { office: async () => null }), []);
  const off = { noticeSettings: async () => ({ on: false }) };
  assert.deepEqual(await noticeChecks(project(), { office: async () => off }), []);
  const on = (notifier) => ({ office: async () => ({ noticeSettings: async () => ({ on: true }), notifierOf: () => notifier }) });
  assert.match((await noticeChecks(project(), on({ program: 'osascript' })))[0].label, /through osascript/);
  assert.match((await noticeChecks(project(), on(null)))[0].label, /^notifier unavailable/);
});

test('with the agent office enabled, the line and `emberdoor notify` read its record; without it, notify exits 2', () => {
  const root = project();
  const home = folder();
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(home, file)), { recursive: true }); fs.writeFileSync(path.join(home, file), text); };
  const asked = { v: 1, ts: new Date().toISOString(), event: 'PermissionRequest', session_id: 's-1', agent_id: 'a-1', agent_type: 'Explore', tool_name: 'Bash', waiting_for: 'permission' };
  write('.claude/plugins/data/emberdoor-office-emberdoor/events.jsonl', `${JSON.stringify(asked)}\n`);
  const { CLAUDE_CONFIG_DIR: _c, CLAUDE_CODE_PLUGIN_CACHE_DIR: _p, CLAUDE_PLUGIN_DATA: _d, ...env } = process.env;
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8', input: JSON.stringify(INPUT), env: { ...env, HOME: home, USERPROFILE: home, EMBERDOOR_PROJECT_DIR: root } });
  write('.claude/settings.json', JSON.stringify({ enabledPlugins: { 'emberdoor-core@emberdoor': true } }));
  assert.doesNotMatch(run('statusline').stdout, /asked you/);
  assert.equal(run('notify', '--check').status, 2);
  write('.claude/settings.json', JSON.stringify({ enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-office@emberdoor': true } }));
  assert.match(run('statusline').stdout, /asked you, no news since: 1/);
  // Which one depends on the machine; that it says so, and shows nothing, does not.
  const check = run('notify', '--check');
  assert.ok([0, 1].includes(check.status), check.stderr);
  assert.match(check.stdout, /^Notifications: /);
});
