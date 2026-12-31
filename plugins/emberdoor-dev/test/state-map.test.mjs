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

describe('a state and its colour on two lines', () => {
  const wrong = (file, text) => { const r = run(MAP, { [file]: text }); assert.equal(r.code, 1, r.all); return r.all; };
  for (const [what, file, text] of [
    ['a condition and its return', 'A.tsx', "export function A({ s }) {\n  if (s === 'paid')\n    return <span className=\"text-danger\" />;\n  return null;\n}\n"],
    ['a block with another call first', 'a.js', "if (s === 'paid') {\n  log();\n  cls = 'text-danger';\n}\n"],
    ['a case', 'a.ts', "switch (s) {\n  case 'paid':\n    return 'text-danger';\n}\n"],
    ['two cases that share one answer', 'a.ts', "switch (s) {\n  case 'paid':\n  case 'other':\n    return 'text-danger';\n}\n"],
    ['an object for each state', 'a.ts', "const tone = {\n  paid: {\n    label: 'Paid',\n    color: 'danger',\n  },\n};\n"],
    ['a choice over three lines', 'A.jsx', "const c = s === 'paid'\n  ? 'text-danger'\n  : 'text-muted';\n"],
    ['a tag of Vue', 'A.vue', "<template>\n  <b v-if=\"s === 'paid'\"\n     class=\"text-danger\">x</b>\n</template>\n"],
    ['the content of a condition in Angular', 'a.component.html', "<ng-container *ngIf=\"s === 'paid'\">\n  <span class=\"text-danger\">x</span>\n</ng-container>\n@if (s === 'other') {\n  <b>y</b>\n}\n"],
  ]) test(what, () => assert.match(wrong(file, text), /NOT THE MAP {2}paid: danger at/));
  test('a colour after the end of the statement, the object or the tag belongs to nobody', () => {
    for (const [file, text] of [
      ['a.js', "const first = 'paid';\nconst alarm = 'text-danger';\n"],
      ['a.js', "const list = [{ value: 'paid' },\n  { tone: 'text-danger' }];\n"],
      ['a.js', "const n = all.filter((x) => x.s === 'paid')\n  .map(() => 'text-danger');\n"],
      ['a.html', "<option value=\"paid\">Paid</option>\n<b class=\"text-danger\">x</b>\n"],
    ]) assert.doesNotMatch(run(MAP, { [file]: text }).all, /paid: danger/, text);
  });
  test('a key takes the colour up to its own comma, and a test is not the product', () => {
    const r = run(MAP, { 'a.js': "const tone = { paid: 'success', other: 'danger', 'not-run': 'neutral' };\n", 'test/a.test.js': "const x = { paid: 'danger' };\n" });
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /Left out: 1 test/);
  });
  test('a state that is written and never met beside a colour is said, and the run is not clean', () => {
    const r = run(MAP, { 'a.js': "const c = { draft: 'neutral' };\nconst x = lookup('paid');\n" });
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /CANNOT TELL {2}paid: written at a\.js:2.*no colour/);
  });
});

describe('a state written as a constant', () => {
  for (const [what, line] of [
    ['a key', "const tone = { [S.PAID]: 'danger' };"], ['a comparison', "if (o.state === Status.Paid) return 'danger';"], ['an assignment', "color[Status.Paid] = 'danger';"],
    ['a case', "switch (s) { case S.PAID: return 'danger'; }"], ['a constant alone', "const t = { [PAID]: 'danger' };"],
  ]) test(`${what} is read, also beside one that is right`, () => {
    const r = run(MAP, { 'a.ts': `${line}\n`, 'b.css': '.is-paid { color: var(--color-text-success); }\n' });
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /TWO TOKENS {2}paid: .*danger at a\.ts:1/);
  });
  test('a class of a CSS module and a property are not a constant', () => assert.doesNotMatch(run(MAP, { 'a.tsx': "const a = <b className={styles.paid} title=\"danger\" />;\n" }).all, /danger at/));
  test('a back end is named, exit 2, until the project says that it holds no interface', () => {
    const css = '.is-paid { color: var(--color-text-success); }\n.is-paid::before { content: "x"; }\n';
    const alone = run(MAP, { 'b.css': css });
    const files = { 'b.css': css, 'api/Main.java': 'class Main {}\n', Dockerfile: 'FROM x\n' };
    const r = run(MAP, files);
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT READ .*api\/Main\.java/);
    const said = run(MAP, { ...files, '.emberdoor/config.json': '{"architecture":{"foldersWithoutInterface":["api"]}}' });
    assert.equal(said.code, alone.code, said.all);
    assert.match(said.all, /Excluded by the project.*api \(1 file\)/);
    assert.match(said.all, /No reader, and no colour noticed.*Dockerfile/);
    assert.match(run(MAP, { 'b.css': css, 'c.css': 'a{}\0' }).all, /NOT READ .*c\.css \(file with a NUL byte\)/);
  });
  test('a language that is not read is named, exit 2', () => {
    const r = run(MAP, { 'b.css': '.is-paid { color: var(--color-text-success); }\n', 'Badge.kt': 'PAID -> Color.Red\n' });
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT READ .*Badge\.kt/);
  });
});
