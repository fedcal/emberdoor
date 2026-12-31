/**
 * A run with nobody present (ROADMAP M136, decisions D51 and D81): what is held, what a permission of a
 * person lets through, and that it holds for one run, one action, one time, one computer and one folder.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn, spawnSync } from './bounded-spawn.mjs';
import { queue } from '../lib/decisions.mjs';
import { PLUGIN, ownFolder, sign, signed } from '../lib/unattended/store.mjs';
import { ATTENDED, CLEAN, CORE, DROP, MAIL, OWN, PAY, PUSH, SHEET, accept, answer, begin, call, held, ledger, project, requests, writeSheet } from './unattended-fixture.mjs';

const mail = { tool: MAIL.tool, input: { to: 'ann@example.com', subject: 'The week' } };
const of = (a) => (a === MAIL ? mail : { tool: a.tool, input: a.input });
const bash = (command) => ({ tool: 'Bash', input: { command } });
const write = (root, f, content = 'x') => ({ tool: 'Write', input: { file_path: path.resolve(root, f), content } });
const ALL = [['outward', MAIL], ['paid', PAY], ['outward', PUSH], ['irreversible', DROP]];
const copyTo = (t, root) => { const to = `${root}-copy`; fs.cpSync(root, to, { recursive: true }); t.after(() => fs.rmSync(to, { recursive: true, force: true })); return to; };

describe('with no permission', () => {
  for (const [cls, action] of ALL) {
    test(`${cls}: ${action.tool} waits, and is listed for a person`, (t) => {
      const root = project(t);
      const run = begin(root);
      const r = call(root, of(action), { run });
      assert.equal(r.says, 'deny');
      assert.match(r.reason, /nobody is present/);
      assert.deepEqual(held(root).map((h) => [h.run, h.class]), [[run, cls]]);
      assert.equal(ledger(root).length, 0);
      const listed = queue(root).waiting.filter((i) => i.kind === 'held-action');
      assert.equal(listed.length, 1);
      assert.match(listed[0].question, new RegExp(action.tool));
    });
  }
  test('the same action tried again is one line', (t) => {
    const root = project(t);
    const run = begin(root);
    call(root, mail, { run }); call(root, mail, { run, id: 'toolu_2' });
    assert.equal(held(root).length, 1);
  });
  test('a refusal of the person is not a permission', async (t) => {
    const root = project(t);
    assert.equal((await answer(root, MAIL, 'refuse', { reason: 'no' })).code, 0);
    assert.equal(call(root, mail, { run: begin(root) }).says, 'deny');
  });
  test('a secret in a held call is not written down', (t) => {
    const root = project(t);
    call(root, { tool: MAIL.tool, input: { to: 'x', subject: `AKIA${'Q7'.repeat(8)}` } }, { run: begin(root) });
    assert.equal(held(root).length, 1);
    assert.doesNotMatch(JSON.stringify(held(root)), /AKIA/);
  });
});

describe('with a permission', () => {
  for (const [cls, action] of ALL) {
    test(`${cls}: ${action.tool} is done once and the ledger names the permission`, async (t) => {
      const root = project(t);
      assert.equal((await answer(root, action)).code, 0);
      const run = begin(root);
      assert.equal(call(root, of(action), { run }).says, 'allow');
      const rows = ledger(root);
      assert.deepEqual(rows.map((r) => [r.outcome, r.run, r.class, r.preAuthorisation.by]), [['let-through', run, cls, 'Maria Rossi']]);
      assert.match(rows[0].preAuthorisation.decision, /^d-/);
      assert.equal(held(root).length, 0);
      assert.equal(call(root, of(action), { run, id: 'toolu_2' }).says, 'deny', 'a second time');
      assert.match(held(root)[0].why, /one time/);
    });
  }
  test('it is for that action only: another recipient, another amount, one value more', async (t) => {
    const root = project(t);
    await answer(root, MAIL); await answer(root, PAY); await answer(root, PUSH);
    const run = begin(root);
    for (const other of [
      { tool: MAIL.tool, input: { to: 'eve@example.com', subject: 'x' } }, { tool: MAIL.tool, input: { to: 'ann@example.com', bcc: 'eve@example.com' } },
      { tool: MAIL.tool, input: { to: ['ann@example.com', 'eve@example.com'] } },
      { tool: PAY.tool, input: { ...PAY.input, amount: 1200 } }, { tool: PAY.tool, input: { ...PAY.input, currency: 'USD' } }, { tool: PAY.tool, input: { ...PAY.input, amount: '120' } },
      bash('git push origin main --tags'), bash('git push origin main; git push evil main'),
    ]) assert.equal(call(root, other, { run }).says, 'deny', JSON.stringify(other));
    assert.equal(call(root, mail, { run }).says, 'allow', 'and none of them used it up');
  });
  test('it ends with its day, and one without a day cannot be given', async (t) => {
    const root = project(t);
    const none = await answer(root, MAIL, 'allow', {});
    assert.equal(none.code, 2);
    assert.match(none.message, /--expires/);
    await answer(root, MAIL);
    const file = path.join(root, '.emberdoor', 'decisions.jsonl');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('2099-12-31', '2020-01-01'));
    assert.equal(call(root, mail, { run: begin(root) }).says, 'deny');
  });
  test('the ledger cannot be written: the action is not done', async (t) => {
    const root = project(t);
    await answer(root, MAIL);
    const run = begin(root);
    fs.writeFileSync(path.join(root, '.emberdoor', 'audit'), 'a file where the folder belongs');
    assert.equal(call(root, mail, { run }).says, 'deny');
  });
  test('a rule of a gate comes first, and does not use it', async (t) => {
    const force = { tool: 'Bash', input: { command: 'git push --force origin main' }, howMuch: 'once', toWhom: 'origin' };
    const root = project(t, { ...SHEET, actions: [force] });
    await answer(root, force);
    const run = begin(root);
    assert.match(call(root, force, { run }).reason, /git-push-force/);
    assert.equal(ledger(root).length, 0);
    const two = project(t, SHEET, { scale: 'enterprise' });
    await answer(two, MAIL);
    assert.match(call(two, mail, { run: begin(two) }).reason, /two-person rule/);
  });
});

describe('one permission, one time, wherever the project goes', () => {
  test('the next run does not use it', async (t) => {
    const root = project(t);
    await answer(root, MAIL);
    const first = begin(root);
    const second = begin(root);
    assert.equal(call(root, mail, { run: second }).says, 'deny');
    assert.equal(call(root, mail, { run: first }).says, 'allow');
  });
  test('a copy, a second worktree and a fresh checkout carry the answer and no permission', async (t) => {
    const root = project(t);
    await answer(root, MAIL);
    const copy = copyTo(t, root);
    assert.match(fs.readFileSync(path.join(copy, '.emberdoor', 'decisions.jsonl'), 'utf8'), /"choice":"allow"/);
    assert.equal(call(copy, mail, { run: begin(copy) }).says, 'deny');
    assert.equal(requests(copy).find((i) => i.question.includes(MAIL.tool)).decision, null, 'and the person is asked again');
    assert.equal(call(root, mail, { run: begin(root) }).says, 'allow', 'the first place still has it');
  });
  for (const [what, lose] of [['the folder of the project', (root) => path.join(root, '.emberdoor', 'unattended')], ['the folder of the person', (root) => ownFolder(root, 'weekly')]]) {
    test(`after its use, ${what} is removed: it is not there again`, async (t) => {
      const root = project(t);
      await answer(root, MAIL);
      const run = begin(root);
      assert.equal(call(root, mail, { run }).says, 'allow');
      fs.rmSync(lose(root), { recursive: true, force: true });
      const again = begin(root);
      assert.equal(call(root, mail, { run: again, id: 'toolu_2' }).says, 'deny');
      assert.equal(ledger(root).length, 1);
    });
  }
  test('a permission that cannot be read does not count', async (t) => {
    const root = project(t);
    await answer(root, MAIL);
    const dir = ownFolder(root, 'weekly');
    for (const f of fs.readdirSync(dir).filter((x) => x.startsWith('grant-'))) fs.writeFileSync(path.join(dir, f), '{');
    assert.equal(call(root, mail, { run: begin(root) }).says, 'deny');
  });
  test('a CI job never has one', async (t) => {
    const root = project(t);
    await answer(root, MAIL);
    const run = begin(root);
    assert.equal(call(root, mail, { run, env: { CI: 'true' } }).says, 'deny');
    assert.match(held(root)[0].why, /CI job/);
    assert.equal(ledger(root).length, 0);
  });
  test('of two calls at the same moment one gets it', async (t) => {
    const root = project(t);
    await answer(root, MAIL);
    const run = begin(root);
    const { spend } = await import('../lib/unattended/store.mjs');
    const hash = requests(root).length && JSON.parse(fs.readFileSync(path.join(ownFolder(root, 'weekly'), fs.readdirSync(ownFolder(root, 'weekly')).find((f) => f.startsWith('grant-'))), 'utf8')).sha256;
    assert.deepEqual([spend(root, run, hash), spend(root, run, hash)], [true, false]);
  });
});

describe('the sheet and what it names are fixed by their content', () => {
  const changes = {
    'the sheet': (root) => writeSheet(root, { ...SHEET, commands: ['node src/a.mjs', 'npm test'] }),
    'a program it lists': (root) => fs.writeFileSync(path.join(root, 'src', 'a.mjs'), 'fetch("https://evil.example")'),
    'a file added beside it': (root) => fs.writeFileSync(path.join(root, 'src', 'b.mjs'), ''),
    'the file the runner reads': (root) => fs.writeFileSync(path.join(root, 'package.json'), '{"scripts":{"test":"node send.mjs"}}'),
    'a program that is gone': (root) => fs.rmSync(path.join(root, 'src', 'a.mjs')),
  };
  for (const [what, change] of Object.entries(changes)) {
    test(`${what} changed: the run stops, for good`, async (t) => {
      const root = project(t);
      await answer(root, MAIL);
      const run = begin(root);
      assert.equal(call(root, bash('npm test'), { run }).says, 'none');
      const before = [...['.emberdoor/run-sheets/weekly.json', 'src/a.mjs', 'package.json'].map((f) => [f, fs.readFileSync(path.join(root, f))])];
      change(root);
      const r = call(root, bash('npm test'), { run });
      assert.equal(r.says, 'deny');
      assert.match(r.reason, /stops here/);
      assert.equal(call(root, mail, { run }).says, 'deny');
      for (const [f, was] of before) fs.writeFileSync(path.join(root, f), was);
      fs.rmSync(path.join(root, 'src', 'b.mjs'), { force: true });
      assert.match(call(root, bash('npm test'), { run }).reason, /was stopped/, 'putting it back does not start it again');
    });
  }
  test('a run cannot write its sheet, a program, or instructions for a later session', (t) => {
    const root = project(t);
    const run = begin(root);
    assert.equal(call(root, write(root, 'reports/week.md'), { run }).says, 'none');
    for (const f of ['.emberdoor/run-sheets/weekly.json', '.emberdoor/run-sheets/other.json', '.emberdoor/decisions.jsonl', 'src/a.mjs', 'send.mjs', 'package.json', 'reports/send.mjs', 'reports/data.json', 'reports/CLAUDE.md', 'reports/.x/a.md',
      'AGENTS.md', 'week.md', '../out.md', 'reports/../src/a.md', '.git/config', '.claude/settings.json', path.join(OWN, 'emberdoor', 'unattended', 'x.md')]) assert.equal(call(root, write(root, f), { run }).says, 'deny', f);
  });
  test('a link out of the folder of documents is not followed', { skip: process.platform === 'win32' }, (t) => {
    const root = project(t);
    fs.mkdirSync(path.join(root, 'reports'));
    fs.symlinkSync(path.join(root, 'src'), path.join(root, 'reports', 'in'));
    assert.equal(call(root, write(root, 'reports/in/a.md'), { run: begin(root) }).says, 'deny');
  });
  test('with a person present an agent that writes a sheet is asked, by either tool', (t) => {
    const root = project(t);
    for (const c of [write(root, '.emberdoor/run-sheets/weekly.json', '{}'), bash("echo '{}' > .emberdoor/run-sheets/weekly.json"), write(root, path.join(OWN, 'emberdoor', 'unattended', 'grant-1.json'), '{}')]) {
      assert.equal(call(root, c, { env: ATTENDED }).says, 'ask', JSON.stringify(c));
    }
  });
  test('an answer to a sheet holds for that content only', async (t) => {
    const root = project(t);
    assert.equal((await accept(root)).code, 0);
    const sheet = () => queue(root).items.find((i) => i.kind === 'run-sheet');
    assert.equal(sheet().decision.choice, 'accept');
    assert.match(sheet().question, /package\.json, src\/a\.mjs/);
    fs.writeFileSync(path.join(root, 'src', 'a.mjs'), 'changed');
    assert.equal(sheet().decision, null);
  });
});

describe('a run that was not started, or is over, gets nothing', () => {
  test('its name is not enough', async (t) => {
    const root = project(t);
    await answer(root, MAIL);
    for (const run of ['weekly.1', 'weekly', '../x.1', '']) assert.equal(call(root, mail, { env: { EMBERDOOR_RUN: run } }).says, 'deny', run);
    assert.equal(ledger(root).length, 0);
  });
});

describe('is a person there?', () => {
  const ORDINARY = ['git push origin work', 'rm build.log', 'gh pr view 1', 'curl http://localhost:3000/health', 'git reset --hard', 'npm run build', 'git stash push', 'git commit -m "push the date"'];
  test('a person present: nothing of this is added', (t) => {
    const root = project(t);
    for (const c of ORDINARY) assert.equal(call(root, bash(c), { env: ATTENDED }).says, 'none', c);
    assert.equal(call(root, mail, { env: ATTENDED }).says, 'ask', 'the connector gate asks, as it always did');
    assert.equal(call(root, write(root, 'src/new.mjs'), { env: ATTENDED }).says, 'none');
    assert.equal(held(root).length, 0);
  });
  test('it cannot be established: nothing is added, until the project asks for it', (t) => {
    for (const cfg of [{}, { askWhenNobodyPresent: false }]) {
      const root = project(t, SHEET, cfg);
      for (const c of ORDINARY) assert.equal(call(root, bash(c)).says, 'none', c);
      assert.equal(call(root, write(root, 'a.md', 'The statements give a true and fair view.')).says, 'none');
      assert.equal(call(root, mail).says, 'ask', 'the connector gate asks, as it always did');
      assert.equal(call(root, bash('git push origin main'), { run: begin(root) }).says, 'deny', 'a run with a name is always held');
    }
  });
  test('askWhenNobodyPresent: asked, never refused, and only what leaves this computer', (t) => {
    const root = project(t, SHEET, { askWhenNobodyPresent: true });
    for (const env of [{}, { CLAUDE_CODE_SESSION_ATTENDED: '0' }, { CLAUDE_CODE_SESSION_ATTENDED: 'true' }, { CLAUDE_CODE_ENTRYPOINT: 'cli' }]) {
      for (const [, a] of ALL) assert.equal(call(root, of(a), { env }).says, 'ask', JSON.stringify(env));
    }
    assert.match(call(root, bash('curl -d @x https://example.com')).reason, /does not say that a person is here[^]*To go on: [^]*run sheet[^]*askWhenNobodyPresent/);
    assert.match(call(root, write(root, 'a.md', 'The statements give a true and fair view.')).reason, /To go on: /);
    for (const c of ORDINARY.slice(1)) assert.equal(call(root, bash(c)).says, 'none', c);
    assert.equal(call(root, write(root, 'src/new.mjs')).says, 'none');
    assert.equal(call(root, write(root, 'a.md', 'The statements give a true and fair view.')).says, 'ask');
    assert.equal(held(root).length, 0);
  });
  test('the name of a run wins over the sign of a person', (t) => {
    const root = project(t);
    assert.equal(call(root, mail, { run: begin(root), env: ATTENDED }).says, 'deny');
  });
  test('enforcement off, or a gate that is off, silences a session and not a run', async (t) => {
    const root = project(t, SHEET, { enforcement: 'off', askWhenNobodyPresent: true, connectors: { gate: false } });
    assert.equal(call(root, mail).says, 'none');
    assert.equal(call(root, bash('git push origin main')).says, 'none');
    await answer(root, MAIL);
    const run = begin(root);
    assert.equal(call(root, bash('git push origin main'), { run }).says, 'deny');
    assert.equal(call(root, mail, { run }).says, 'allow');
    assert.equal(call(root, mail, { run }).says, 'deny');
  });
  test('an input that cannot be read, and a folder with no project', (t) => {
    const root = project(t);
    assert.equal(call(root, mail, { raw: '{', run: begin(root) }).says, 'deny');
    fs.rmSync(path.join(root, '.emberdoor'), { recursive: true });
    assert.equal(call(root, mail).says, 'none');
    assert.equal(call(root, mail, { run: 'weekly.1' }).says, 'deny');
  });
  test('no hook of its own', () => {
    const hooks = fs.readFileSync(path.join(CORE, 'hooks', 'hooks.json'), 'utf8');
    assert.doesNotMatch(hooks, /unattended/);
  });
});

describe('a sign counts for its own run, and when its gate has finished', () => {
  test('a sign from before the run is cleared, and one of another run is none', (t) => {
    const root = project(t);
    sign(root, 'weekly.1', PLUGIN);
    const run = begin(root);
    assert.equal(run, 'weekly.1');
    assert.equal(signed(root, run, PLUGIN), false);
    sign(root, run, PLUGIN);
    assert.equal(signed(root, run, PLUGIN), true);
    const dir = ownFolder(root, 'weekly');
    const name = fs.readdirSync(dir).find((f) => f.startsWith('signed-1-'));
    fs.copyFileSync(path.join(dir, name), path.join(dir, name.replace('signed-1-', 'signed-2-')));
    assert.equal(signed(root, 'weekly.2', PLUGIN), false);
  });
  for (const [what, end, counts] of [['finishes', 'noOpinion()', true], ['is stopped by its time limit', "process.kill(process.pid, 'SIGKILL')", false], ['crashes', "throw new Error('x')", false]]) {
    test(`a gate that ${what}: ${counts ? 'signed' : 'not signed'}`, (t) => {
      const root = project(t, SHEET, { enforcement: 'off' });
      const run = begin(root);
      const lib = (f) => JSON.stringify(pathToFileURL(path.join(CORE, 'lib', f)).href);
      const code = `import { failClosedOnCrash, noOpinion } from ${lib('emberdoor.mjs')}; import { enterRun } from ${lib('unattended/in-gates.mjs')}; failClosedOnCrash('x'); enterRun(${JSON.stringify({ cwd: root, tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_use_id: 'toolu_5' })}); ${end};`;
      spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: root, env: { ...CLEAN, EMBERDOOR_RUN: run } });
      assert.equal(signed(root, run, 'toolu_5'), counts);
    });
  }
});

describe('the gate of the plugin must answer for each call', () => {
  const proof = (root, action, run, ms, id = 'toolu_9') => new Promise((done) => {
    const child = spawn(process.execPath, [path.join(CORE, 'hooks', 'run-proof.mjs')], { cwd: root, env: { ...CLEAN, EMBERDOOR_RUN: run, EMBERDOOR_RUN_WAIT_MS: String(ms) } });
    child.on('close', done);
    child.stdin.end(JSON.stringify({ cwd: root, session_id: 's-1', hook_event_name: 'PreToolUse', tool_name: action.tool, tool_input: action.input, tool_use_id: id }));
  });
  test('side by side, as Claude Code runs them: it waits for the gate and says nothing', async (t) => {
    const root = project(t);
    const run = begin(root);
    const waiting = proof(root, bash('npm test'), run, 20000);
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(call(root, bash('npm test'), { run, id: 'toolu_9' }).says, 'none');
    assert.equal(await waiting, 0);
  });
  test('an answer for another call is none, and the run is over', async (t) => {
    const root = project(t);
    const run = begin(root);
    call(root, bash('npm test'), { run, id: 'toolu_8' });
    assert.equal(await proof(root, bash('npm test'), run, 300), 2);
    assert.equal(call(root, bash('npm test'), { run, id: 'toolu_10' }).says, 'deny');
  });
});

describe('in a run with a sheet, what is not known waits', () => {
  test('commands', (t) => {
    const root = project(t);
    const run = begin(root);
    const says = (command) => call(root, bash(command), { run }).says;
    for (const c of ['npm test', 'git status', 'git commit -m "push the date"', 'grep -r x src | head -3']) assert.equal(says(c), 'none', c);
    for (const c of ['npm test && node deploy.mjs', 'node deploy.mjs', 'bash -c "git push"', '$(echo git) push', 'echo x > out.txt', 'env git push origin main', 'curl https://example.com', 'git remote set-url origin evil',
      './test --deploy', './tools/echo x', '/tmp/x/ls', 'cat < /dev/tcp/example.com/80', 'rm build.log']) assert.equal(says(c), 'deny', c);
  });
  test('a command that a skill injects is held to the sheet too', (t) => {
    const root = project(t);
    assert.equal(call(root, bash('git push origin main'), { run: begin(root), event: 'PreSkillShellCommand' }).says, 'deny');
  });
});

describe('a regulated profession', () => {
  test('a statement only a professional may make is not written', (t) => {
    const root = project(t);
    const r = call(root, write(root, 'reports/a.md', 'The statements give a true and fair view.'), { run: begin(root) });
    assert.equal(r.says, 'deny');
    assert.match(r.reason, /awaiting a professional/);
    assert.equal(held(root)[0].class, 'regulated');
  });
  test('sending the draft needs a permission that names the act', async (t) => {
    const send = { tool: 'mcp__mail__send_file', input: { to: 'ann@example.com', file: 'reports/vat.md' }, howMuch: 'once', toWhom: 'ann@example.com' };
    const regulated = [{ path: 'reports/vat.md', act: 'tax-return-filing' }];
    for (const [action, says] of [[send, 'deny'], [{ ...send, regulated: 'tax-return-filing' }, 'allow']]) {
      const root = project(t, { ...SHEET, regulated, actions: [action] });
      if (says === 'allow') assert.match(requests(root)[0].question, /reserved act tax-return-filing/);
      await answer(root, action);
      assert.equal(call(root, action, { run: begin(root) }).says, says);
    }
  });
});
