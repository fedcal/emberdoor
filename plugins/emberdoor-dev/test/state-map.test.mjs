/** Domain states and one meaning for each colour (REQ-CRAFT-024, -025). */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'design-palette', 'scripts', 'check-state-map.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-states-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const MAP = {
  draft: { message: 'neutral', icon: 'pencil', label: 'Draft' },
  paid: { message: 'success', icon: 'check', label: 'Paid' },
  overdue: { message: 'error', icon: 'clock', label: 'Overdue' },
  shipped: { own: 'the parcel team sorts by it all day', token: '--color-state-shipped', icon: 'truck', label: 'Shipped' },
};
function run(states, files) {
  const root = path.join(tmp, `s${n += 1}`);
  fs.mkdirSync(root);
  const map = path.join(tmp, `s${n}.json`);
  fs.writeFileSync(map, typeof states === 'string' ? states : JSON.stringify({ states }));
  for (const [f, text] of Object.entries(files ?? {})) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); }
  const r = spawnSync(process.execPath, [SCRIPT, map, ...(files ? ['--source', root] : [])], { encoding: 'utf8' });
  return { code: r.status, all: r.stdout + r.stderr };
}

describe('the map', () => {
  test('a complete map passes', () => { const r = run(MAP); assert.equal(r.code, 0, r.all); });
  for (const [what, change, said] of [
    ['a state with neither a message state nor a reason', { paid: { icon: 'check', label: 'Paid' } }, /paid.*message state.*reason/],
    ['a message state that does not exist', { paid: { message: 'good', icon: 'check', label: 'Paid' } }, /paid.*"good"/],
    ['a colour of its own with no token', { paid: { own: 'because', icon: 'check', label: 'Paid' } }, /paid.*token/],
    ['no label', { paid: { message: 'success', icon: 'check' } }, /paid.*label/],
    ['no icon', { paid: { message: 'success', label: 'Paid' } }, /paid.*icon/],
    ['the same colour and the same cue', { archived: { message: 'neutral', icon: 'pencil', label: 'draft' } }, /draft and archived.*same colour.*same icon and label/],
  ]) test(`${what} is a finding`, () => { const r = run({ ...MAP, ...change }); assert.equal(r.code, 1, r.all); assert.match(r.all, said); });
  test('the same colour with another cue is what a map is for', () => assert.equal(run({ ...MAP, archived: { message: 'neutral', icon: 'box', label: 'Archived' } }).code, 0));
  test('nothing to read is exit 2', () => { assert.equal(run('{').code, 2); assert.equal(run({}).code, 2); });
});

/** The same two mistakes, a state with two tokens and a token with two states, in two stacks. */
const REACT = {
  'Badge.css': '.badge--paid { color: var(--color-text-success); }\n.badge--overdue { color: var(--color-text-danger); }\n',
  'Row.tsx': "export const tone = {\n  paid: 'var(--color-surface-info)',\n  overdue: 'var(--color-text-danger)',\n};\nexport const Row = ({ s }) => <b className={s === 'draft' ? 'text-danger' : ''}>{s}</b>;\n",
};
const ANGULAR = {
  'app/badge.component.scss': '.badge {\n  &.is-paid { background: $success; }\n  &.is-overdue { background: $danger; }\n}\n',
  'app/row.component.html': '<b\n  [class.text-warning]="row.status === \'paid\'">{{ row.status }}</b>\n<i [style.color]="row.status === \'draft\' ? \'var(--danger)\' : null">x</i>\n',
};
describe('the scan of a product', () => {
  for (const [stack, files, two, both] of [
    ['CSS and React', REACT, /TWO TOKENS {2}paid: success at Badge\.css:1; info at Row\.tsx:2/, /TWO STATES {2}danger: .*draft at Row\.tsx:5.*overdue at Badge\.css:2/],
    ['SCSS and Angular', ANGULAR, /TWO TOKENS {2}paid: success at app\/badge\.component\.scss:2; warning at app\/row\.component\.html:2/, /TWO STATES {2}danger: .*draft at app\/row\.component\.html:3.*overdue at app\/badge\.component\.scss:3/],
  ]) test(stack, () => {
    const r = run(MAP, files);
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, two);
    assert.match(r.all, both);
  });
  test('two states that the map gives one message state may share its token', () => {
    const r = run({ ...MAP, archived: { message: 'neutral', icon: 'box', label: 'Archived' } }, { 'a.css': '.is-draft::before{content:"d";color:var(--color-text-neutral)}.is-archived::before{content:"a";color:var(--color-text-neutral)}' });
    assert.equal(r.code, 0, r.all);
  });
  test('a token that is not the one of the map is a finding', () => {
    const r = run(MAP, { 'a.css': '.is-paid::before{content:"ok";color:var(--color-text-danger)}' });
    assert.equal(r.code, 1);
    assert.match(r.all, /NOT THE MAP {2}paid: danger at a\.css:1, the map says success/);
  });
  test('a mark with no text and no picture whose state is only a colour is a finding (SC 1.4.1)', () => {
    const r = run(MAP, { 'a.html': '<span class="dot dot--paid"></span>', 'a.css': '.dot--paid{background:var(--color-surface-success)}' });
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /COLOUR ALONE {2}a\.html:1.*1\.4\.1/);
  });
  test('a rule that changes only a colour, with no markup in sight, is said and not judged', () => {
    const r = run(MAP, { 'a.css': '.badge--paid{color:var(--color-text-success)}' });
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /CANNOT TELL {2}a\.css:1.*paid/);
  });
  test('with its text in the markup, it is clean', () => {
    const r = run(MAP, { 'a.css': '.badge--paid{color:var(--color-text-success)}', 'a.html': '<span class="badge badge--paid">Paid</span>' });
    assert.equal(r.code, 0, r.all);
  });
  test('a source with none of the states is not a pass', () => assert.equal(run(MAP, { 'a.css': 'a{color:red}' }).code, 2));
});
