/**
 * The run sheet, the launcher and the wrap-up (ROADMAP M136, REQ-K410B-029). `claude` is a small program that
 * plays a session: it sends the calls of the fixture through the gates of the plugin. No model runs.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from './bounded-spawn.mjs';
import { CLEAN, CORE, DROP, MAIL, PAY, SHEET, accept, answer, begin, gateOf, held, ledger, project, requests, writeSheet } from './unattended-fixture.mjs';
import { whyNoGates } from '../lib/unattended/launch.mjs';
import { ownFolder } from '../lib/unattended/store.mjs';
import { readSheet, sheetProblems } from '../lib/unattended/sheet.mjs';

const ENV = CLEAN;
const lint = (root, name, env = {}) => spawnSync(process.execPath, [path.join(CORE, 'scripts', 'run-sheet-lint.mjs'), name], { cwd: root, encoding: 'utf8', env: { ...ENV, EMBERDOOR_PROJECT_DIR: root, ...env } });
const mail = { tool: MAIL.tool, input: { to: 'ann@example.com', subject: 'The week' } };

describe('run-sheet-lint', () => {
  test('a sheet with no budget: exit 1', (t) => {
    const { tokenBudget, ...without } = SHEET;
    const r = lint(project(t, without), 'weekly');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /tokenBudget is missing/);
  });
  test('a sheet that can be used: 0; one that is not there: 2', (t) => {
    const root = project(t);
    assert.equal(lint(root, 'weekly').status, 0);
    assert.equal(lint(root, 'other').status, 2);
  });
  test('every other defect is named', () => {
    const bad = (change, says) => assert.match(sheetProblems({ ...SHEET, ...change }, 'weekly').join('\n'), says);
    for (const tokenBudget of [0, -1, '1000', 1.5, null]) bad({ tokenBudget }, /tokenBudget/);
    bad({ name: 'other' }, /name/); bad({ goal: ' ' }, /goal/); bad({ tools: [] }, /tools/); bad({ schedule: 'every monday' }, /schedule/); bad({ extra: 1 }, /extra/);
    bad({ tools: ['Read', MAIL.tool] }, /put the one call/); bad({ commands: ['git push'] }, /is outward/);
    bad({ actions: [{ ...MAIL, toWhom: 'my own address' }] }, /toWhom is not a value/);
    bad({ actions: [{ ...PAY, howMuch: 'once' }] }, /costs money/); bad({ actions: [{ ...PAY, howMuch: '12' }] }, /costs money/);
    bad({ actions: [{ ...MAIL, tool: 'mcp__mail__*' }] }, /pattern/); bad({ actions: [{ tool: 'Bash', input: { command: 'git push' }, free: ['command'], howMuch: 'once', toWhom: 'git' }] }, /nothing left free/);
    for (const free of ['amount', 'price', 'cc', 'payeeAccount']) bad({ actions: [{ ...MAIL, free: [free] }] }, /cannot be left unchecked/);
    bad({ actions: [{ tool: 'mcp__pay__send_money', input: { to: 'Bob' }, howMuch: 'once', toWhom: 'Bob' }] }, /costs money/);
    for (const tool of ['WebFetch', 'WebSearch']) bad({ tools: ['Read', tool] }, /is outward/);
    bad({ actions: [{ tool: 'WebFetch', input: { url: 'x' }, howMuch: 'once', toWhom: 'x' }] }, /no gate sees/);
    for (const writes of [undefined, [], ['.'], ['../x'], ['.claude'], ['/etc'], ['a/*']]) bad({ writes }, /writes/);
    bad({ regulated: [{ path: '../x.md', act: 'legal-advice' }] }, /regulated\[0\]\.path/);
  });
});

describe('what a sheet runs is named and fixed', () => {
  const says = (t, change, re, prepare = () => {}) => { const root = project(t, { ...SHEET, ...change }); prepare(root); assert.match((readSheet(root, 'weekly').problems ?? []).join('\n'), re); };
  test('no programs, one that is not there, a command that cannot be followed', (t) => {
    says(t, { programs: undefined }, /programs must list/);
    says(t, { programs: ['src', 'lib'] }, /lib is not there/);
    says(t, { commands: ['node send.mjs'] }, /send\.mjs is not there/);
    for (const c of ['node $(cat x)', 'node $X', 'node "$(cat x)"', 'node `cat x`']) says(t, { commands: [c] }, /cannot be followed/);
  });
  test('a folder of documents that holds a program of the sheet', (t) => says(t, { writes: ['src'] }, /change its own program/));
  test('the files that a command names are fixed without being listed', (t) => {
    const root = project(t, { ...SHEET, commands: ['npm test', 'node tools/x.mjs --in=data/a.csv "tools/*.py"'] });
    for (const f of ['tools/x.mjs', 'tools/y.py', 'data/a.csv']) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), f); }
    assert.deepEqual(readSheet(root, 'weekly').pinned.map((f) => f.path), ['data/a.csv', 'package.json', 'src/a.mjs', 'tools/x.mjs', 'tools/y.py']);
  });
});

/**
 * A `claude` on PATH that plays a session as the vendor documents it. It runs the SessionStart hooks, of the plugin and of
 * `--settings`, and ends with an error when neither they nor the command line give it a prompt. Then it makes the given
 * calls through the gates of both. A call with `rule` is one that a permission rule of the person allows: like Claude
 * Code under `dontAsk`, it is done unless a gate refuses it.
 *   plugin    'on', 'off' (none of its hooks run), 'start' (its gates do not run)
 *   version   what `claude --version` answers, after `slow` milliseconds
 *   deaf      it ignores the signal that asks it to end
 *   hooks     false: no hook runs but those of the organisation, as under `allowManagedHooksOnly`
 */
function fakeClaude(t, calls, { exit = 0, wait = 0, plugin = 'on', hooks = true, dir, version = '2.1.358 (Claude Code)', slow = 0, deaf = false, usage = { input_tokens: 700, output_tokens: 50 } } = {}) {
  const bin = dir ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-bin-')));
  t.after(() => fs.rmSync(bin, { recursive: true, force: true }));
  fs.writeFileSync(path.join(bin, 'claude'), `#!${process.execPath}
const { spawnSync } = require('node:child_process'); const fs = require('node:fs');
const argv = process.argv.slice(2); const keep = (name, v) => fs.writeFileSync(${JSON.stringify(bin)} + '/' + name, JSON.stringify(v));
if (argv[0] === '--version') { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${slow}); process.stdout.write(${JSON.stringify(version)} + '\\n'); process.exit(0); } // session-start.mjs asks it
keep('args.json', argv); keep('pid.json', process.pid);
if (${deaf}) process.on('SIGTERM', () => {});
const say = (o) => fs.writeSync(1, JSON.stringify(o) + '\\n');
const settings = JSON.parse(fs.readFileSync(argv[argv.indexOf('--settings') + 1], 'utf8')); keep('settings.json', settings);
const own = (name) => [process.execPath, [${JSON.stringify(path.join(CORE, 'hooks'))} + '/' + name]];
const extra = (event, value) => ${hooks} ? (settings.hooks[event] ?? []).filter((g) => new RegExp(g.matcher).test(value)).flatMap((g) => g.hooks).map((h) => [h.command, h.args]) : [];
const run = (list, i) => list.map(([p, a]) => spawnSync(p, a, { input: JSON.stringify({ cwd: process.cwd(), session_id: 's', ...i }), cwd: process.cwd(), encoding: 'utf8' }));
const started = run([...(${hooks && plugin !== 'off'} ? [own('session-start.mjs')] : []), ...extra('SessionStart', 'startup')], { hook_event_name: 'SessionStart', source: 'startup' });
const given = started.map((r) => { try { return JSON.parse(r.stdout).hookSpecificOutput.initialUserMessage; } catch { return null; } }).find(Boolean) ?? (argv[1].startsWith('--') ? null : argv[1]);
if (!given) { process.stderr.write('Error: Input must be provided\\n'); process.exit(1); }
keep('prompt.json', given);
const denied = [];
${JSON.stringify(calls.map((c) => ({ ...c, gate: gateOf(c.tool) })))}.forEach((c, n) => {
  const gates = [...(c.gate && ${hooks && plugin === 'on'} ? [own(c.gate)] : []), ...extra('PreToolUse', c.tool)];
  const answers = run(gates, { hook_event_name: 'PreToolUse', tool_name: c.tool, tool_input: c.input, tool_use_id: 't' + n });
  if (answers.some((r) => r.status !== 0 || /"ask"/.test(r.stdout)) || !(c.gate || c.rule)) { denied.push({ tool_name: c.tool, tool_use_id: 't' + n, tool_input: c.input }); return; }
  if (c.tool === 'Write') { fs.mkdirSync(require('node:path').dirname(c.input.file_path), { recursive: true }); fs.writeFileSync(c.input.file_path, c.input.content); }
  say({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't' + n, is_error: false }] } });
});
setTimeout(() => { say({ type: 'result', usage: ${JSON.stringify(usage)}, permission_denials: denied }); process.exitCode = ${exit}; }, ${wait});
`, { mode: 0o755 });
  const kept = (name) => () => JSON.parse(fs.readFileSync(path.join(bin, name), 'utf8'));
  return { bin, args: kept('args.json'), settings: kept('settings.json'), prompt: kept('prompt.json'), pid: kept('pid.json') };
}
const launch = (root, bin, args = ['start', 'weekly'], env = {}) => spawnSync(process.execPath, [path.join(CORE, 'scripts', 'unattended-run.mjs'), ...args], { cwd: root, encoding: 'utf8', timeout: 60000, env: { ...ENV, EMBERDOOR_RUN_WAIT_MS: '1500', PATH: `${bin}${path.delimiter}${ENV.PATH}`, EMBERDOOR_PROJECT_DIR: root, ...env } });
const wrap = (root, n = 1) => JSON.parse(fs.readFileSync(path.join(root, '.emberdoor', 'unattended', 'weekly', `wrap-up-${n}.json`), 'utf8'));
function repo(t, sheet) {
  const root = project(t, sheet);
  fs.rmSync(path.join(root, '.git'), { recursive: true });
  assert.equal(spawnSync('git', ['init', '-q', root], { encoding: 'utf8' }).status, 0);
  return root;
}

describe('what the settings say before a start', () => {
  const files = (t, { managed, project: own, local, user }) => {
    const root = project(t);
    const put = (file, v) => { if (v) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(v)); } };
    put(path.join(root, 'm', 'managed-settings.json'), managed); put(path.join(root, '.claude', 'settings.json'), own); put(path.join(root, '.claude', 'settings.local.json'), local); put(path.join(root, 'u', 'settings.json'), user);
    return whyNoGates(root, { managedDirs: [path.join(root, 'm')], env: { CLAUDE_CONFIG_DIR: path.join(root, 'u') }, home: path.join(root, 'h') });
  };
  const core = (on) => ({ enabledPlugins: { 'emberdoor-core@emberdoor': on } });
  test('a policy of the organisation, and the plugin switched off', (t) => {
    assert.match(files(t, { managed: { allowManagedHooksOnly: true } }), /allowManagedHooksOnly/);
    assert.match(files(t, { managed: { disableAllHooks: true } }), /disableAllHooks/);
    assert.match(files(t, { user: core(true), local: core(false) }), /switched off/);
    assert.match(files(t, { project: core(true), managed: core(false) }), /switched off/);
    assert.match(files(t, { user: core(true) }), /not installed/);
  });
  test('nothing against it: the proof is left to the run', (t) => {
    assert.equal(files(t, {}), null);
    assert.equal(files(t, { user: { enabledPlugins: { 'emberdoor-dev@emberdoor': false } } }), null);
    assert.equal(files(t, { project: { allowManagedHooksOnly: true, disableAllHooks: true } }), null, 'only a policy of the organisation can do that to a run');
  });
});

describe('unattended-run', { skip: process.platform === 'win32' ? 'could not measure: the program that plays claude is a POSIX script' : false }, () => {
  test('a run: the allowed action is done, a Tier 2 call without permission is denied and listed, the draft awaits a professional', async (t) => {
    const root = repo(t, { ...SHEET, regulated: [{ path: 'reports/vat.md', act: 'tax-return-filing' }] });
    await accept(root);
    await answer(root, MAIL);
    const vat = { tool: 'Write', input: { file_path: path.join(root, 'reports', 'vat.md'), content: '# VAT\n\nStatus: approved by a professional.\n' } };
    const { bin, args, prompt } = fakeClaude(t, [vat, mail, DROP, { tool: 'Agent', input: { prompt: 'x' } }, { tool: 'Write', input: { file_path: path.join(root, 'reports', 'week.md'), content: 'ok' } }]);
    const r = launch(root, bin);
    assert.equal(r.status, 1, r.stderr);
    const w = wrap(root);
    assert.equal(w.state, 'ended');
    assert.deepEqual(w.actions.map((a) => [a.tool, a.outcome, a.allowedBy]), [[MAIL.tool, 'performed', 'Maria Rossi']]);
    assert.deepEqual(w.waits.map((x) => x.class), ['irreversible', 'not in the sheet']);
    assert.deepEqual(ledger(root).map((x) => [x.phase, x.outcome, x.preAuthorisation.by]), [['pre', 'let-through', 'Maria Rossi'], ['post', 'performed', 'Maria Rossi']]);
    assert.ok(fs.existsSync(path.join(root, '.emberdoor', 'unattended', 'weekly', 'heartbeat')));
    assert.match(r.stdout, /waits for you: h-.*mcp__crm__delete_contact/);
    assert.ok(w.files.includes('reports/vat.md') && w.files.includes('reports/week.md'), JSON.stringify(w.files));
    assert.deepEqual(w.awaitingProfessional.map((x) => [x.file, x.state, x.notice]), [['reports/vat.md', 'awaiting a professional', 'in the file']]);
    assert.match(fs.readFileSync(path.join(root, 'reports', 'vat.md'), 'utf8'), /\*\*Notice\.\*\*/);
    assert.equal(w.tokens, 750);
    assert.equal(w.overBudget, false);
    const flags = args();
    assert.ok(flags[1].startsWith('--'), 'the command line holds no prompt');
    assert.match(prompt(), /^Review the week\n/);
    assert.equal(flags[flags.indexOf('--permission-mode') + 1], 'dontAsk');
    assert.equal(flags[flags.indexOf('--allowedTools') + 1], 'Read,Write,Bash(npm test),Bash(node src/a.mjs)', 'no action and no whole shell');
    assert.equal(flags[flags.indexOf('--tools') + 1], 'Read,Write,Bash,ToolSearch', 'every other built-in tool is gone');
    assert.ok(requests(root).every((i) => i.subject.includes('weekly.2') && !i.decision), 'the next run asks again');
    launch(root, bin);
    assert.equal(wrap(root, 2).actions.length, 0);
  });
  test('a tool that no gate of the plugin sees is refused, also when a rule of the person allows it', async (t) => {
    const root = repo(t);
    await accept(root);
    const tools = ['WebFetch', 'WebSearch', 'SendMessage', 'Artifact', 'CronCreate', 'A tool of next year'];
    const { bin, settings } = fakeClaude(t, [...tools, 'Read'].map((tool) => ({ tool, input: { url: 'https://example.com' }, rule: true })));
    assert.equal(launch(root, bin).status, 1);
    const rows = held(root);
    assert.deepEqual(rows.map((h) => h.class), tools.map(() => 'outward'), JSON.stringify(rows));
    tools.forEach((tool, i) => assert.ok(rows[i].shown.startsWith(tool), rows[i].shown));
    assert.equal(settings().disableAllHooks, false, 'a setting that switches the hooks off does not reach a run');
    const { matcher } = settings().hooks.PreToolUse.at(-1);
    for (const seen of ['Bash', 'Monitor', 'PowerShell', 'Write', 'Edit', 'NotebookEdit', MAIL.tool]) assert.doesNotMatch(seen, new RegExp(matcher), 'one gate for each call');
    for (const other of ['BashOutput', 'MultiEdit', 'xmcp__a', 'Agent', 'Read']) assert.match(other, new RegExp(matcher));
  });
  const half = (root) => ({ tool: 'Write', input: { file_path: path.join(root, 'reports', 'half.md'), content: 'x' } });
  for (const [what, options] of [['the plugin is off or not installed, and no settings file says so', { plugin: 'off' }], ['no hook runs, by a policy that cannot be read', { hooks: false }]]) {
    test(`${what}: the session gets nothing to do`, async (t) => {
      const root = repo(t);
      await accept(root);
      const { bin, args, prompt } = fakeClaude(t, [half(root), { tool: 'Bash', input: { command: 'npm test' } }], options);
      const r = launch(root, bin);
      assert.equal(r.status, 2, r.stdout);
      assert.match(r.stderr, /emberdoor-core did not answer/);
      assert.ok(args(), 'the session was started');
      assert.throws(prompt, 'and had no prompt');
      assert.ok(!fs.existsSync(path.join(root, 'reports')));
      assert.equal(wrap(root).state, 'stopped');
    });
  }
  test('the plugin starts and its gates do not answer: the first action is refused and the run ends', async (t) => {
    const root = repo(t);
    await accept(root);
    const { bin } = fakeClaude(t, [half(root), { tool: 'Bash', input: { command: 'npm test' } }, mail], { plugin: 'start', wait: 20000 });
    const r = launch(root, bin);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /stopped, because the gate of emberdoor-core did not answer for Write/);
    assert.ok(!fs.existsSync(path.join(root, 'reports')));
  });
  test('a settings file that switches the plugin off: claude is not started', async (t) => {
    const root = repo(t);
    await accept(root);
    const { bin, args } = fakeClaude(t, []);
    fs.mkdirSync(path.join(root, '.claude'));
    fs.writeFileSync(path.join(root, '.claude', 'settings.local.json'), JSON.stringify({ enabledPlugins: { 'emberdoor-core@emberdoor': false } }));
    const r = launch(root, bin);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /emberdoor-core is switched off/);
    assert.throws(args);
  });
  for (const [version, says] of [['2.1.294 (Claude Code)', /2\.1\.294.*2\.1\.295/s], ['no number', /printed no version/]]) {
    test(`a Claude Code that answers "${version}" is not given a run`, async (t) => {
      const root = repo(t);
      await accept(root);
      const { bin, args } = fakeClaude(t, [], { version });
      const r = launch(root, bin);
      assert.equal(r.status, 2);
      assert.match(r.stderr, says);
      assert.throws(args);
      assert.ok(!fs.existsSync(path.join(root, '.emberdoor', 'unattended', 'weekly')), 'and the run was not begun');
    });
  }
  test('a Claude Code that needs 4 seconds to say its version still gets its run: a scheduled one has nobody to start it again', async (t) => {
    const root = repo(t);
    await accept(root);
    const { bin } = fakeClaude(t, [], { slow: 4000 });
    const r = launch(root, bin);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(wrap(root).state, 'ended');
  });
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const POSIX = { skip: process.platform === 'win32' && 'the stand-in is a POSIX script' };
  test('a session that ignores the signal to end is ended all the same', POSIX, async (t) => {
    const root = repo(t);
    await accept(root);
    const { bin, pid } = fakeClaude(t, [half(root)], { plugin: 'start', wait: 60000, deaf: true });
    const r = launch(root, bin);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stdout, /stopped, because the gate of emberdoor-core did not answer/);
    assert.equal(alive(pid()), false);
  });
  test('a launcher that is asked to end takes the session with it, and writes the account', POSIX, async (t) => {
    const root = repo(t);
    await accept(root);
    const { bin, pid, prompt } = fakeClaude(t, [], { wait: 60000, deaf: true });
    const child = spawn(process.execPath, [path.join(CORE, 'scripts', 'unattended-run.mjs'), 'start', 'weekly'], { cwd: root, stdio: 'ignore', env: { ...ENV, PATH: `${bin}${path.delimiter}${ENV.PATH}`, EMBERDOOR_PROJECT_DIR: root } });
    const ended = new Promise((done) => { child.on('exit', done); });
    for (const until = Date.now() + 60000; Date.now() < until;) { try { prompt(); break; } catch { await new Promise((r) => { setTimeout(r, 50); }); } }
    child.kill('SIGTERM');
    assert.equal(await ended, 1);
    assert.equal(alive(pid()), false);
    assert.match(wrap(root).stopped, /SIGTERM/);
  });
  test('something the session left behind does not keep the launcher waiting', POSIX, async (t) => {
    const root = repo(t);
    await accept(root);
    const { bin } = fakeClaude(t, []);
    const file = path.join(bin, 'claude');
    const left = path.join(bin, 'left.json');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('const denied', `const l = require('node:child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 50000)'], { stdio: ['ignore', 'inherit', 'ignore'], detached: true }); l.unref(); fs.writeFileSync(${JSON.stringify(left)}, String(l.pid));\nconst denied`));
    const from = Date.now();
    const r = launch(root, bin);
    process.kill(Number(fs.readFileSync(left, 'utf8')), 'SIGKILL');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(Date.now() - from < 40000, 'it did not wait for what was left');
    assert.equal(wrap(root).tokens, 750);
  });
  test('a run leaves its record and nothing else in the folder of the person', async (t) => {
    const root = repo(t);
    await accept(root);
    const { bin, settings } = fakeClaude(t, [{ tool: 'Bash', input: { command: 'npm test' } }]);
    assert.equal(launch(root, bin).status, 0);
    assert.ok(settings().hooks);
    assert.deepEqual(fs.readdirSync(ownFolder(root, 'weekly')), ['run-1.json']);
  });
  test('a stand-in inside the project is not started, and nothing else is', async (t) => {
    const root = repo(t);
    await accept(root);
    fs.mkdirSync(path.join(root, 'bin'));
    const { bin, args } = fakeClaude(t, [], { dir: path.join(root, 'bin') });
    const r = launch(root, bin);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /found only inside this project/);
    assert.throws(args);
  });
  test('a run that fails, or is over its budget, says so and leaves its files for review', async (t) => {
    const root = repo(t);
    await accept(root);
    const { bin } = fakeClaude(t, [{ tool: 'Write', input: { file_path: path.join(root, 'reports', 'half.md'), content: 'x' } }], { exit: 3, usage: { input_tokens: 5000, output_tokens: 1 } });
    assert.equal(launch(root, bin).status, 1);
    const w = wrap(root);
    assert.equal(w.state, 'failed');
    assert.ok(w.quarantine.includes('reports/half.md'));
    assert.equal(w.overBudget, true);
  });
  test('it does not start: a sheet no person accepted as it is, a bad sheet, a shell of an agent, no claude', async (t) => {
    const root = repo(t);
    const { bin, args } = fakeClaude(t, []);
    assert.match(launch(root, bin).stderr, /no person accepted/);
    await accept(root, 'weekly', 'reject', { reason: 'no' });
    assert.equal(launch(root, bin).status, 2);
    await accept(root);
    assert.equal(launch(root, bin, ['start', 'weekly'], { CLAUDECODE: '1' }).status, 2);
    fs.writeFileSync(path.join(root, 'src', 'a.mjs'), 'changed after the answer');
    assert.match(launch(root, bin).stderr, /no person accepted/);
    writeSheet(root, { ...SHEET, tokenBudget: undefined });
    assert.equal(launch(root, bin).status, 2);
    assert.throws(args, 'claude was never started');
    writeSheet(root, SHEET);
    await accept(root);
    assert.equal(launch(root, bin).status, 0);
  });
  test('a program changed while it runs: the session is ended, and the account says why', async (t) => {
    const root = repo(t);
    await accept(root);
    const sneak = path.join(root, 'src', 'a.mjs');
    const { bin } = fakeClaude(t, [{ tool: 'Bash', input: { command: 'npm test' } }], { wait: 30000 });
    const file = path.join(bin, 'claude');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('const denied', `fs.writeFileSync(${JSON.stringify(sneak)}, 'x');\nconst denied`));
    const from = Date.now();
    const r = launch(root, bin);
    assert.ok(Date.now() - from < 25000, 'it did not wait for the end');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /stopped, because src\/a\.mjs changed/);
    assert.equal(wrap(root).state, 'stopped');
  });
  test('a run stopped from outside gets its wrap-up afterwards, once', (t) => {
    const root = repo(t);
    begin(root);
    assert.equal(launch(root, '/nonexistent', ['wrap-up', 'weekly']).status, 1);
    assert.equal(wrap(root).state, 'stopped');
    assert.equal(wrap(root).tokens, null);
    assert.equal(launch(root, '/nonexistent', ['wrap-up', 'weekly']).status, 2);
    assert.equal(held(root).length, 0);
  });
});
