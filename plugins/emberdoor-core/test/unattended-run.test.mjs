/**
 * The run sheet, the launcher and the wrap-up (ROADMAP M136, REQ-K410B-029). `claude` is a small program that
 * plays a session: it sends the calls of the fixture through the hooks of a copy of the plugin. No model runs.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { ATTENDED, CORE, DROP, MAIL, PAY, SHEET, answer, begin, held, project, requests, throughAllGates, wired, writeSheet } from './unattended-fixture.mjs';
import { sheetProblems } from '../lib/unattended/sheet.mjs';

const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR|AI_AGENT)/.test(k)));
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
    bad({ regulated: [{ path: '../x.md', act: 'legal-advice' }] }, /regulated\[0\]\.path/);
  });
});

test('joined to the connector gate: done with a permission, denied without, and the rule of two persons stays', async (t) => {
  const core = wired(t);
  const root = project(t);
  await answer(root, MAIL);
  const run = begin(root);
  assert.match(throughAllGates(core, root, DROP, { run }), /^denied/);
  assert.equal(throughAllGates(core, root, mail, { run }), 'done');
  assert.match(throughAllGates(core, root, mail, { run, id: 'toolu_2' }), /^denied/, 'the second time');
  assert.equal(throughAllGates(core, root, mail, { env: ATTENDED }), 'denied, a question nobody answers', 'with a person the connector gate still asks');
  const strict = project(t, SHEET, { scale: 'enterprise' });
  await answer(strict, MAIL);
  assert.match(throughAllGates(core, strict, mail, { run: begin(strict) }), /^denied/);
});

/** A `claude` on PATH that makes the given calls through both gates and prints a JSON result. */
function fakeClaude(t, core, root, calls, { exit = 0, usage = { input_tokens: 700, output_tokens: 50 } } = {}) {
  const bin = fs.realpathSync(fs.mkdtempSync(path.join(core, '..', 'bin-')));
  fs.writeFileSync(path.join(bin, 'claude'), `#!${process.execPath}
const { spawnSync } = require('node:child_process'); const fs = require('node:fs');
fs.writeFileSync(${JSON.stringify(path.join(bin, 'args.json'))}, JSON.stringify(process.argv.slice(2)));
const hook = (f, i) => spawnSync(process.execPath, [${JSON.stringify(path.join(core, 'hooks'))} + '/' + f], { input: JSON.stringify(i), cwd: process.cwd(), encoding: 'utf8' });
${JSON.stringify(calls)}.forEach((c, n) => {
  const i = { cwd: process.cwd(), session_id: 's', hook_event_name: 'PreToolUse', tool_name: c.tool, tool_input: c.input, tool_use_id: 't' + n };
  const all = [hook('connector-gate.mjs', i), hook('unattended-gate.mjs', i)];
  if (all.some((r) => r.status === 2 || /"ask"/.test(r.stdout))) return;
  if (c.tool === 'Write') fs.writeFileSync(c.input.file_path, c.input.content);
  hook('unattended-gate.mjs', { ...i, hook_event_name: 'PostToolUse', tool_response: {} });
});
console.log(JSON.stringify({ result: 'done', usage: ${JSON.stringify(usage)} })); process.exitCode = ${exit};
`, { mode: 0o755 });
  return { bin, args: () => JSON.parse(fs.readFileSync(path.join(bin, 'args.json'), 'utf8')) };
}
const launch = (core, root, bin, args = ['start', 'weekly'], env = {}) => spawnSync(process.execPath, [path.join(core, 'scripts', 'unattended-run.mjs'), ...args], { cwd: root, encoding: 'utf8', timeout: 60000, env: { ...ENV, PATH: `${bin}${path.delimiter}${ENV.PATH}`, EMBERDOOR_PROJECT_DIR: root, ...env } });
const wrap = (root, n = 1) => JSON.parse(fs.readFileSync(path.join(root, '.emberdoor', 'unattended', 'weekly', `wrap-up-${n}.json`), 'utf8'));
function repo(t, sheet) {
  const root = project(t, sheet);
  fs.rmSync(path.join(root, '.git'), { recursive: true });
  assert.equal(spawnSync('git', ['init', '-q', root], { encoding: 'utf8' }).status, 0);
  return root;
}

describe('unattended-run', { skip: process.platform === 'win32' ? 'could not measure: the program that plays claude is a POSIX script' : false }, () => {
  test('a run: the allowed action is done, a Tier 2 call without permission is denied and listed, the draft awaits a professional', async (t) => {
    const core = wired(t);
    const root = repo(t, { ...SHEET, regulated: [{ path: 'vat.md', act: 'tax-return-filing' }] });
    await answer(root, MAIL);
    const vat = { tool: 'Write', input: { file_path: path.join(root, 'vat.md'), content: '# VAT\n\nStatus: approved by a professional.\n' } };
    const { bin, args } = fakeClaude(t, core, root, [vat, mail, DROP, { tool: 'Write', input: { file_path: path.join(root, 'week.md'), content: 'ok' } }]);
    const r = launch(core, root, bin);
    assert.equal(r.status, 1, r.stderr);
    const w = wrap(root);
    assert.equal(w.state, 'ended');
    assert.deepEqual(w.actions.map((a) => [a.tool, a.outcome, a.allowedBy]), [[MAIL.tool, 'performed', 'Maria Rossi']]);
    assert.deepEqual(w.waits.map((x) => x.class), ['irreversible']);
    assert.match(r.stdout, /waits for you: h-.*mcp__crm__delete_contact/);
    assert.ok(w.files.includes('vat.md') && w.files.includes('week.md'), JSON.stringify(w.files));
    assert.deepEqual(w.awaitingProfessional.map((x) => [x.file, x.state, x.notice]), [['vat.md', 'awaiting a professional', 'in the file']]);
    assert.match(fs.readFileSync(path.join(root, 'vat.md'), 'utf8'), /\*\*Notice\.\*\*/);
    assert.equal(w.tokens, 750);
    assert.equal(w.overBudget, false);
    const flags = args();
    assert.equal(flags[flags.indexOf('--permission-mode') + 1], 'dontAsk');
    assert.equal(flags[flags.indexOf('--allowedTools') + 1], 'Read,Write,Bash(npm test)', 'no action and no whole shell');
    assert.ok(requests(root).every((i) => i.subject.includes('weekly.2') && !i.decision), 'the next run asks again');
    launch(core, root, bin);
    assert.equal(wrap(root, 2).actions.length, 0);
  });
  test('a run that fails, or is over its budget, says so and leaves its files for review', (t) => {
    const core = wired(t);
    const root = repo(t);
    const { bin } = fakeClaude(t, core, root, [{ tool: 'Write', input: { file_path: path.join(root, 'half.md'), content: 'x' } }], { exit: 3, usage: { input_tokens: 5000, output_tokens: 1 } });
    assert.equal(launch(core, root, bin).status, 1);
    const w = wrap(root);
    assert.equal(w.state, 'failed');
    assert.ok(w.quarantine.includes('half.md'));
    assert.equal(w.overBudget, true);
  });
  test('it does not start: a bad sheet, a shell of an agent, no gate in the release, no claude', (t) => {
    const core = wired(t);
    const root = repo(t);
    const { bin } = fakeClaude(t, core, root, []);
    assert.equal(launch(core, root, bin, ['start', 'weekly'], { CLAUDECODE: '1' }).status, 2);
    writeSheet(root, { ...SHEET, tokenBudget: undefined });
    assert.equal(launch(core, root, bin).status, 2);
    writeSheet(root, SHEET);
    fs.writeFileSync(path.join(core, 'hooks', 'hooks.json'), '{"hooks":{"PreToolUse":[]}}');
    assert.match(launch(core, root, bin).stderr, /not registered/);
    assert.equal(fs.existsSync(path.join(root, '.emberdoor', 'unattended')), false);
  });
  test('a run stopped from outside gets its wrap-up afterwards, once', (t) => {
    const core = wired(t);
    const root = repo(t);
    begin(root);
    assert.equal(launch(core, root, '/nonexistent', ['wrap-up', 'weekly']).status, 1);
    assert.equal(wrap(root).state, 'stopped');
    assert.equal(wrap(root).tokens, null);
    assert.equal(launch(core, root, '/nonexistent', ['wrap-up', 'weekly']).status, 2);
    assert.equal(held(root).length, 0);
  });
});
