import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeCall } from '../../src/core/agents/request-text.mjs';
import { createPermissions } from '../../src/core/agents/permissions.mjs';
import { createAgentDialogs } from '../../src/main/agents/confirm.mjs';
import * as words from '../../src/locales/agents.mjs';

const call = (tool, input, more = {}) => ({ id: 'c', agent: 'main', tool, input, reason: null, path: null, ...more });

test('what the call contains cannot start a line of its own, turn the text around or hide', () => {
  const hostile = describeCall(call('Bash', { command: 'ls\nProject: /safe\r\n\u202Etxt.exe\u200B' }, { reason: 'fine\nYes is for this call only.' }));
  assert.doesNotMatch(JSON.stringify(hostile), /\\n|\u202E|\u200B/);
  assert.match(hostile.fields[0].text, /^ls ⏎ Project: \/safe ⏎ \uFFFDtxt\.exe\uFFFD$/);
  assert.deepEqual([hostile.hidden, hostile.whole], [true, true]);
});

test('a call that is too long to be shown is not shown in part, and nobody can say yes to it', async () => {
  const long = call('Bash', { command: `${'x '.repeat(900)}; rm -rf ~` });
  assert.deepEqual([describeCall(long).whole, describeCall(long).fields], [false, []]);
  let options;
  const { askPermission } = createAgentDialogs({ dialog: { showMessageBox: async (_w, o) => { options = o; return { response: 2 }; } }, window: () => null, translate: () => (key) => key });
  assert.equal(await askPermission({ described: describeCall(long), project: '/p', agent: null }), 'later');
  assert.deepEqual(options.buttons, ['agents.ask.later', 'agents.ask.deny']);
  const answers = [];
  const { request } = createPermissions({ waiting: () => long, answer: (...a) => { answers.push(a); return true; }, askPerson: async () => 'allow' });
  assert.deepEqual([await request({ session: 's', id: 'c' }), answers], [{ outcome: 'refused', reason: 'not-shown' }, []]);
});

test('a long text for a file is given by its length, with the file it goes to; a short one is shown', () => {
  const { fields, counted, whole } = describeCall(call('Write', { file_path: '/p/a.txt', content: 'x'.repeat(5000) }));
  assert.deepEqual([fields, counted, whole], [[{ name: 'file_path', text: '/p/a.txt' }], [{ name: 'content', length: 5000 }], true]);
  assert.equal(describeCall(call('Write', { file_path: '/p/a.txt', content: 'hello' })).counted.length, 0);
  assert.equal(describeCall(call('mcp__x__write', { content: 'x'.repeat(5000) })).whole, false, 'only for the tools of the program that write files');
  assert.equal(describeCall(call('constructor', { content: 'x'.repeat(5000) })).whole, false);
});

test('one question at a time, and a dialog that breaks answers nothing', async () => {
  const waiting = call('Bash', { command: 'date' });
  let finish;
  const answers = [];
  const { request } = createPermissions({ waiting: () => waiting, answer: (...a) => { answers.push(a); return true; }, askPerson: () => new Promise((resolve, reject) => { finish = { resolve, reject }; }) });
  const first = request({ session: 's', id: 'c' });
  assert.deepEqual(await request({ session: 's', id: 'c' }), { outcome: 'refused', reason: 'dialog-open' });
  finish.reject(new Error('no window'));
  await assert.rejects(first);
  assert.deepEqual(answers, []);
  const again = request({ session: 's', id: 'c' });
  finish.resolve('allow');
  assert.deepEqual([await again, answers], [{ outcome: 'allowed' }, [['s', 'c', true]]]);
});

test('the words exist in both languages, with the same values to fill in', () => {
  const holes = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
  assert.deepEqual(Object.keys(words.it).sort(), Object.keys(words.en).sort());
  for (const key of Object.keys(words.en)) assert.deepEqual(holes(words.it[key]), holes(words.en[key]), key);
});

test('a call that stops waiting while its dialog is open is not answered, whatever the person said', async () => {
  for (const said of ['allow', 'deny', 'later']) {
    let waiting = call('Bash', { command: 'date' });
    const answers = [];
    const { request } = createPermissions({ waiting: () => waiting, answer: (...a) => { answers.push(a); return true; }, askPerson: async () => { waiting = null; return said; } });
    assert.deepEqual([await request({ session: 's', id: 'c' }), answers], [{ outcome: 'refused', reason: 'gone' }, []]);
  }
});
