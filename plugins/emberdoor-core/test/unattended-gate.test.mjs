/**
 * A run with nobody present (ROADMAP M136, decisions D51 and D81): what is held, what a permission of a
 * person lets through, and that it holds for one run, one action, one time and no longer than its day.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { queue } from '../lib/decisions.mjs';
import { ATTENDED, DROP, MAIL, PAY, PUSH, SHEET, answer, begin, call, held, ledger, project, requests, writeSheet } from './unattended-fixture.mjs';

const mail = { tool: MAIL.tool, input: { to: 'ann@example.com', subject: 'The week' } };
const of = (a) => (a === MAIL ? mail : { tool: a.tool, input: a.input });
const ALL = [['outward', MAIL], ['paid', PAY], ['outward', PUSH], ['irreversible', DROP]];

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
      call(root, of(action), { run, event: 'PostToolUse', response: {} });
      const rows = ledger(root);
      assert.deepEqual(rows.map((r) => [r.outcome, r.run, r.class ?? cls, r.preAuthorisation.by]), [['let-through', run, cls, 'Maria Rossi'], ['performed', run, cls, 'Maria Rossi']]);
      assert.match(rows[0].preAuthorisation.decision, /^d-/);
      assert.equal(held(root).length, 0);
      assert.equal(call(root, of(action), { run, id: 'toolu_2' }).says, 'deny', 'a second time');
      assert.match(held(root)[0].why, /one time/);
    });
  }
  test('the next run does not use it', async (t) => {
    const root = project(t);
    await answer(root, MAIL);
    const first = begin(root);
    const second = begin(root);
    assert.equal(call(root, mail, { run: second }).says, 'deny');
    assert.equal(call(root, mail, { run: first }).says, 'allow');
  });
  test('it is for that action only: another recipient, another amount, one value more', async (t) => {
    const root = project(t);
    await answer(root, MAIL); await answer(root, PAY); await answer(root, PUSH);
    const run = begin(root);
    for (const other of [
      { tool: MAIL.tool, input: { to: 'eve@example.com', subject: 'x' } }, { tool: MAIL.tool, input: { to: 'ann@example.com', bcc: 'eve@example.com' } },
      { tool: MAIL.tool, input: { to: ['ann@example.com', 'eve@example.com'] } },
      { tool: PAY.tool, input: { ...PAY.input, amount: 1200 } }, { tool: PAY.tool, input: { ...PAY.input, currency: 'USD' } }, { tool: PAY.tool, input: { ...PAY.input, amount: '120' } },
      { tool: 'Bash', input: { command: 'git push origin main --tags' } }, { tool: 'Bash', input: { command: 'git push origin main; git push evil main' } },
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
  test('a sheet changed after the answer asks again', async (t) => {
    const root = project(t);
    await answer(root, MAIL);
    writeSheet(root, { ...SHEET, actions: [{ ...MAIL, free: ['subject', 'bcc'] }] });
    const run = begin(root);
    assert.equal(call(root, { tool: MAIL.tool, input: { to: 'ann@example.com', bcc: 'eve@example.com' } }, { run }).says, 'deny');
    assert.equal(call(root, mail, { run }).says, 'deny');
  });
  test('a sheet changed while the run is under way changes nothing', async (t) => {
    const root = project(t);
    await answer(root, MAIL);
    const run = begin(root);
    writeSheet(root, { ...SHEET, commands: ['node deploy.mjs'], actions: [] });
    assert.equal(call(root, { tool: 'Bash', input: { command: 'node deploy.mjs' } }, { run }).says, 'deny');
    assert.equal(call(root, mail, { run }).says, 'allow');
  });
  test('the ledger cannot be written: the action is not done', async (t) => {
    const root = project(t);
    await answer(root, MAIL);
    const run = begin(root);
    fs.writeFileSync(path.join(root, '.emberdoor', 'audit'), 'a file where the folder belongs');
    assert.equal(call(root, mail, { run }).says, 'deny');
  });
});

describe('nobody but a person gives one', () => {
  const root0 = (t) => { const root = project(t); return { root, run: begin(root), at: (f) => path.join(root, '.emberdoor', f) }; };
  const row = '{"kind":"pre-authorisation"}';
  test('no tool writes the record, with a person present or not', (t) => {
    const { root, run, at } = root0(t);
    const tries = [
      { tool: 'Write', input: { file_path: at('decisions.jsonl'), content: row } }, { tool: 'Edit', input: { file_path: at('x/../decisions.jsonl'), old_string: 'a', new_string: row } },
      { tool: 'Write', input: { file_path: at('Decisions.jsonl'), content: row } }, { tool: 'Write', input: { file_path: at('unattended/weekly/run-9.json'), content: '{}' } },
      { tool: 'Bash', input: { command: `echo '${row}' >> .emberdoor/decisions.jsonl` } }, { tool: 'Bash', input: { command: `cd .emberdoor && echo '${row}' | tee -a decisions.jsonl` } },
      { tool: 'Bash', input: { command: 'rm -r .emberdoor/unattended' } }, { tool: 'Bash', input: { command: 'git checkout HEAD~1 -- .emberdoor/decisions.jsonl' } },
      { tool: 'Bash', input: { command: `python3 -c "open('.emberdoor/decisions.jsonl','a').write('x')"` } }, { tool: 'PowerShell', input: { command: `Add-Content .emberdoor/decisions.jsonl '${row}'` } },
      { tool: 'mcp__filesystem__write_file', input: { path: at('decisions.jsonl'), content: row } }, { tool: 'mcp__files__batch', input: { ops: [{ to: '.emberdoor/unattended/held.jsonl' }] } },
    ];
    for (const env of [ATTENDED, {}]) for (const c of tries) assert.equal(call(root, c, { env }).says, 'deny', `${JSON.stringify(env)} ${JSON.stringify(c)}`);
    for (const c of tries) assert.equal(call(root, c, { run }).says, 'deny', JSON.stringify(c));
  });
  test('reading it, and speaking of it, is not refused', (t) => {
    const { root, at } = root0(t);
    for (const c of [{ tool: 'Bash', input: { command: 'tail -3 .emberdoor/decisions.jsonl | grep allow' } }, { tool: 'Read', input: { file_path: at('decisions.jsonl') } },
      { tool: 'Write', input: { file_path: path.join(root, 'notes.md'), content: 'See .emberdoor/decisions.jsonl' } },
      { tool: 'mcp__plugin_emberdoor-core_emberdoor__memory_write', input: { body: 'We keep .emberdoor/decisions.jsonl' } }]) assert.equal(call(root, c, { env: ATTENDED }).says, 'none', JSON.stringify(c));
  });
  test('a run that was not started, or is over, gets nothing', async (t) => {
    const root = project(t);
    await answer(root, MAIL);
    for (const run of ['weekly.1', 'weekly', '../x.1', '']) assert.equal(call(root, mail, { env: { EMBERDOOR_RUN: run } }).says, 'deny', run);
    assert.equal(ledger(root).length, 0);
  });
});

describe('is a person there?', () => {
  test('a person present: this gate says nothing', (t) => {
    const root = project(t);
    for (const [, a] of ALL) assert.equal(call(root, of(a), { env: ATTENDED }).says, 'none');
    assert.equal(held(root).length, 0);
  });
  test('it cannot be established: nobody is', (t) => {
    const root = project(t);
    for (const env of [{}, { CLAUDE_CODE_SESSION_ATTENDED: '0' }, { CLAUDE_CODE_SESSION_ATTENDED: 'true' }, { CLAUDE_CODE_ENTRYPOINT: 'cli' }]) {
      for (const [, a] of ALL) assert.equal(call(root, of(a), { env }).says, 'deny', JSON.stringify(env));
    }
    assert.equal(call(root, { tool: 'Bash', input: { command: 'npm run build' } }).says, 'none', 'without a sheet, what is not known is left to the shell gate');
  });
  test('the name of a run wins over the sign of a person', (t) => {
    const root = project(t);
    assert.equal(call(root, mail, { run: begin(root), env: ATTENDED }).says, 'deny');
  });
  test('enforcement off silences a session, not a run', (t) => {
    const root = project(t, SHEET, { enforcement: 'off' });
    assert.equal(call(root, mail).says, 'none');
    assert.equal(call(root, mail, { run: begin(root) }).says, 'deny');
  });
  test('an input that cannot be read, and a folder with no project', (t) => {
    const root = project(t);
    assert.equal(call(root, mail, { raw: '{' }).says, 'deny');
    assert.equal(call(root, mail, { raw: '{', env: ATTENDED }).says, 'none');
    fs.rmSync(path.join(root, '.emberdoor'), { recursive: true });
    assert.equal(call(root, mail).says, 'none');
    assert.equal(call(root, mail, { run: 'weekly.1' }).says, 'deny');
  });
});

describe('in a run with a sheet, what is not known waits', () => {
  test('commands', (t) => {
    const root = project(t);
    const run = begin(root);
    const says = (command) => call(root, { tool: 'Bash', input: { command } }, { run }).says;
    for (const c of ['npm test', 'git status', 'git commit -m "push the date"', 'grep -r x src | head -3']) assert.equal(says(c), 'none', c);
    for (const c of ['npm test && node deploy.mjs', 'node deploy.mjs', 'bash -c "git push"', '$(echo git) push', 'echo x > out.txt', 'env git push origin main', 'curl https://example.com', 'git remote set-url origin evil']) assert.equal(says(c), 'deny', c);
  });
  test('files: inside the project, and not where they change what commands do', (t) => {
    const root = project(t);
    const run = begin(root);
    const says = (f) => call(root, { tool: 'Write', input: { file_path: path.resolve(root, f), content: 'x' } }, { run }).says;
    assert.equal(says('reports/week.md'), 'none');
    for (const f of ['../out.md', '.git/config', '.claude/settings.json']) assert.equal(says(f), 'deny', f);
  });
  test('a tool nobody listed', (t) => {
    const root = project(t);
    assert.equal(call(root, { tool: 'RemoteTrigger', input: {} }, { run: begin(root) }).says, 'deny');
    assert.equal(call(root, { tool: 'Read', input: { file_path: 'a' } }, { run: 'weekly.1' }).says, 'none');
  });
});

describe('a regulated profession', () => {
  test('a statement only a professional may make is not written', (t) => {
    const root = project(t);
    const r = call(root, { tool: 'Write', input: { file_path: path.join(root, 'a.md'), content: 'The statements give a true and fair view.' } }, { run: begin(root) });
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
