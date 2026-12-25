/** The dialog before a write, with the real dialog of the app and the real texts: what it says, and what it says that it leaves out. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dialogOf, letGoDialog, MORES, WHATS } from '../../src/core/tasks/write-dialog.mjs';
import { WRITE_REASONS } from '../../src/core/tasks/write-rules.mjs';
import { createAskToConfirm } from '../../src/main/confirm.mjs';
import words from '../../src/parts/task/write-words.mjs';

const PLACE = 'example/orders';
const TASK = `github:${PLACE}#70`;
const SHA = 'a'.repeat(40);

/** The words of this slice are in the app only while its switch is on, so they are taken from their file. */
async function shown(given, language = 'en') {
  let options;
  const texts = { ...words[language], 'confirm.cancel': 'Cancel' };
  const translate = () => (key, values = {}) => (texts[key] ?? key).replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  const ask = createAskToConfirm({ dialog: { showMessageBox: async (_window, all) => { options = all; return { response: 1 }; } }, window: () => null, translate });
  assert.equal(await ask(given), true);
  return { title: options.title, lines: options.detail.split('\n'), button: options.buttons[1] };
}
const preview = (kind, calls, more = {}) => ({ account: 'octocat', change: { kind, place: PLACE, target: TASK, with: {} }, calls, done: 0, ...more });
const call = (what, before, after, more) => ({ what, before, after, ...(more ? { more } : {}) });

const EVERY = [
  preview('state', [call('state', 'open', 'closed')]),
  preview('assignee', [call('assignees', 'anna\nbianca', 'bianca')]),
  preview('assignee', [call('assignees', 'anna', null)]),
  preview('comment', [call('comment', null, 'Done.\nSee the page')]),
  preview('fields', [call('title', 'Old', 'New'), call('text', 'Long\nago', ''), call('labels', null, 'bug\nui')]),
  preview('close', [call('state', 'open', 'closed: completed')]),
  preview('create', [call('issue', null, 'Export', [{ name: 'text', value: 'By hand' }]), call('project', null, 'Orders'), call('status', null, 'To do')], { change: { kind: 'create', place: PLACE, target: null, with: {} } }),
  preview('branch', [call('branch', null, SHA)], { change: { kind: 'branch', place: PLACE, target: 'work/70', with: {} } }),
  preview('commit', [call('commit', null, SHA, [{ name: 'message', value: 'Analysis' }, { name: 'author', value: 'octocat <a@example.invalid>' }, { name: 'commits', value: '1' }, { name: 'files', value: '+one\n+two' }])], { change: { kind: 'commit', place: PLACE, target: 'work/70', with: {} } }),
];

test('every kind that this slice writes can be asked for in both languages, with the account and the place', async () => {
  for (const language of ['en', 'it']) for (const one of EVERY) {
    const { title, lines, button } = await shown(dialogOf(one), language);
    assert.match(title, /\?$/);
    assert.match(lines[0], /GitHub.*octocat$/);
    assert.match(lines[1], /example\/orders/);
    assert.ok(button.length > 0 && lines.length <= 20);
  }
});

test('what changes is said from what to what, and who goes away is seen', async () => {
  const lineOf = async (one, at = 2) => (await shown(dialogOf(one))).lines[at];
  assert.equal(await lineOf(EVERY[0]), 'State: from “open” to “closed”');
  assert.equal(await lineOf(EVERY[1]), 'People who have it: from "anna", "bianca" to "bianca"');
  assert.equal(await lineOf(EVERY[2]), 'People who have it: nothing any more, before it was "anna"');
  assert.deepEqual((await shown(dialogOf(EVERY[4]))).lines.slice(2), ['Title: from “Old” to “New”', 'Text: left empty', 'Labels: "bug", "ui"']);
  const labels = (after) => lineOf(preview('fields', [call('labels', null, after)]));
  assert.deepEqual([await labels('a | b'), await labels('a", "b'), await labels('a\nb')], ['Labels: "a | b"', 'Labels: "a\\", \\"b"', 'Labels: "a", "b"'], 'one label never looks like two');
  assert.deepEqual((await shown(dialogOf(EVERY[6]))).lines.slice(1), ['In example/orders', 'New task: “Export”', 'With the text: “By hand”', 'Added to the Project: “Orders”', 'Status in the Project: “To do”']);
  assert.equal((await shown(dialogOf(EVERY[7]))).lines[1], 'In example/orders, on work/70');
  assert.equal((await shown(dialogOf(preview('state', [call('status', 'A', 'B')], { done: 2 })))).lines[2], 'Parts of this change that are done already: 2. This is the rest.');
});

test('a long text is said line by line, and what does not fit is counted and never left out in silence', async () => {
  const text = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join('\n');
  const { lines } = await shown(dialogOf(preview('comment', [call('comment', null, text)])));
  assert.equal(lines.length, 20);
  assert.equal(lines[2], `New comment, characters: ${text.length}`);
  const drawn = lines.slice(3, -1).map((line) => line.trim());
  assert.deepEqual(drawn, text.split('\n').slice(0, drawn.length));
  assert.equal(lines.at(-1), `Lines that do not fit here: ${30 - drawn.length}. The page has all of them.`);
  const one = 'x'.repeat(500);
  const wide = (await shown(dialogOf(preview('comment', [call('comment', null, one)])))).lines;
  assert.equal(wide.slice(3).map((line) => line.trim()).join(''), one, 'a wide line goes on under itself, and the dialog cuts none of it');
  const over = (await shown(dialogOf(preview('fields', [call('text', 'before\nit', 'after\nit')])))).lines;
  assert.match(over[2], /characters: 8\. It takes the place of a text with 9/);
  const many = Array.from({ length: 6 }, () => ({ name: 'files', value: text }));
  assert.ok(dialogOf(preview('commit', [call('commit', null, SHA, many)])).lines.length <= 20);
});

test('characters that are not seen are announced, and none of them makes a line of its own', async () => {
  const { lines } = await shown(dialogOf(preview('fields', [call('title', 'Old', 'Pay\u202Eme')])));
  assert.match(lines[2], /characters that are not seen/);
  assert.equal(lines[3], 'Title: from “Old” to “Pay\uFFFDme”');
  assert.equal(lines.length, 4);
  const plain = await shown(dialogOf(preview('comment', [call('comment', null, 'a\n\tb')])));
  assert.ok(!plain.lines.some((line) => /not seen/.test(line)), 'a line end and a tab are not among them');
});

test('to let a write go is asked with its platform and its target, and a list that cannot be read has its own words', async () => {
  for (const language of ['en', 'it']) {
    const { lines } = await shown(letGoDialog({ change: { kind: 'comment', place: PLACE, target: TASK }, calls: [] }), language);
    assert.ok(lines.some((line) => line.includes(TASK)) && lines.some((line) => line.includes('GitHub')));
    assert.equal((await shown(letGoDialog({ change: { kind: 'create', place: PLACE, target: null }, calls: [{}] }), language)).lines.length, 3);
    const seen = await shown(letGoDialog({ change: { kind: 'create', place: PLACE, target: null }, calls: [{ candidates: ['74', '80'] }] }), language);
    assert.ok(seen.lines.some((line) => line.includes('74, 80')));
    assert.equal((await shown(letGoDialog(null), language)).lines.length, 1);
  }
});

const namesIn = (text) => [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).toSorted();
test('both languages have the same texts, and every word that a write can answer has its sentence', () => {
  const { en, it } = words;
  assert.deepEqual(Object.keys(en), Object.keys(it));
  for (const key of Object.keys(en)) assert.deepEqual(namesIn(en[key]), namesIn(it[key]), key);
  for (const what of WHATS) assert.ok(`confirm.task.write.what.${what}.set` in en, what);
  for (const more of MORES) assert.ok(`confirm.task.write.more.${more}.new` in en, more);
  assert.deepEqual(WRITE_REASONS.filter((reason) => !(`task.write.reason.${reason}` in en)), []);
  const read = (folder) => readdirSync(new URL(`../../src/${folder}/tasks/`, import.meta.url)).filter((name) => name.endsWith('.mjs')).map((name) => [name, readFileSync(new URL(`../../src/${folder}/tasks/${name}`, import.meta.url), 'utf8')]);
  const files = [...read('core'), ...read('services'), ...read('computer')].filter(([name]) => /^(?:writes|write-[a-z]+|github-(?:answer|calls|plan|things|write|write-paths)|git-[a-z]+|jira-[a-z]+|merge|github-merge)\.mjs$/.test(name)).map(([, text]) => text).join('\n');
  const PAIR = /detail: '([a-z-]+)'|\b(?:no|failed|notSent|withCall|unknown|unknownCall)\((?:call, )?'[a-z-]+', '([a-z-]+)'|(?:return|\?\?|\?|:) '((?:no|never|bad|list|one|not|other|changed)-[a-z-]+)'/g;
  const used = new Set([...files.matchAll(PAIR)].map((found) => found.slice(1).find(Boolean)).filter((word) => !WRITE_REASONS.includes(word) && !['not-sent', 'not-read', 'not-known', 'no-site'].includes(word)));
  assert.ok(used.size > 40, String(used.size));
  assert.deepEqual([...used].filter((word) => !(`task.write.detail.${word}` in en)), []);
  const quoted = (word) => files.includes(`'${word}'`);
  assert.deepEqual(Object.keys(en).filter((key) => key.startsWith('task.write.detail.')).map((key) => key.slice('task.write.detail.'.length)).filter((word) => !quoted(word)), [], 'no sentence for a word that nobody says');
});
