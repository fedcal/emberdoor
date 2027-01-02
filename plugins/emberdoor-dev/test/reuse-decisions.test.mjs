/** Reuse before writing, the decisions (ROADMAP M149; REQ-CRAFT-051, -053 to -057). */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { judgeSharing, isDomainName } from '../skills/find-existing-code/scripts/judge-sharing.mjs';
import { interfaceProblems, readInterface } from '../skills/find-existing-code/scripts/check-interface.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = path.join(PLUGIN, 'skills', 'find-existing-code');
const FIX = path.join(PLUGIN, 'test', 'fixtures', 'reuse');
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-reuse-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const write = (root, files) => { for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); } };
const git = (root, ...args) => { const r = spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const repo = (files) => { const root = path.join(tmp, `r${n += 1}`); fs.mkdirSync(root); write(root, files); git(root, 'init', '-q', '-b', 'main'); git(root, 'add', '-A'); git(root, 'commit', '-qm', 'start'); return root; };
const run = (script, args, cwd = tmp) => { const r = spawnSync(process.execPath, [path.join(SKILL, 'scripts', script), ...args], { cwd, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };

describe('share or leave apart', () => {
  const cases = JSON.parse(read(path.join(FIX, 'sharing-cases.json')));
  test('six written cases, three of each', () => assert.deepEqual(cases.map((c) => c.expected), ['extract', 'extract', 'extract', 'leave', 'leave', 'leave']));
  for (const c of cases) test(`${c.expected}: ${c.what}`, () => {
    const r = judgeSharing(c.case);
    assert.equal(r.answer, c.expected, JSON.stringify(r));
    assert.ok(r.reasons.join(' ').includes(c.reason), r.reasons.join(' '));
    if (c.expected === 'leave') assert.ok(r.changes, 'it says what would change the answer');
    if (c.step) assert.match(r.step, new RegExp(c.step));
  });
  test('a switch for one caller sends the piece back into its callers', () => {
    const r = judgeSharing({ name: 'price', copies: ['a:1', 'b:1', 'c:1'], sameReason: true, because: 'x', flags: [{ name: 'forInvoice', callers: ['invoice'] }] });
    assert.equal(r.answer, 'put back');
    assert.match(r.reasons[0], /forInvoice.*invoice/);
    assert.equal(judgeSharing({ ...cases[0].case, flags: [{ name: 'rounded', callers: ['a', 'b'] }] }).answer, 'extract');
  });
  test('without the reason it asks, and it does not decide', () => {
    for (const change of [{ sameReason: undefined }, { because: ' ' }, { copies: ['a:1', 'a:1'] }]) assert.equal(judgeSharing({ ...cases[0].case, ...change }).answer, 'ask');
    assert.deepEqual(['netPrice', 'handleData', 'utils', 'processItems', 'permission_check'].map(isDomainName), [true, false, false, false, true]);
  });
  test('the example of the skill, as printed; the history is a figure beside it', () => {
    const page = read(path.join(SKILL, 'SKILL.md'));
    const root = repo({ 'src/cart.js': 'a', 'src/invoice.js': 'a', 'case.json': /```json\n([\s\S]*?)```/.exec(page)[1] });
    write(root, { 'src/cart.js': 'b' }); git(root, 'commit', '-qam', 'one');
    const r = run('judge-sharing.mjs', ['case.json', '--root', '.'], root);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^EXTRACT\n/);
    assert.match(r.out, /Next step: an internal package/);
    assert.match(r.out, /History: 1 of 2 commits/);
    write(root, { 'ask.json': '{"name":"x"}', 'bad.json': '[]' });
    assert.equal(run('judge-sharing.mjs', ['ask.json'], root).code, 1);
    assert.equal(run('judge-sharing.mjs', ['bad.json'], root).code, 2);
  });
});

describe('the interface of a shared component', () => {
  const page = read(path.join(FIX, 'quantity-field.md'));
  const files = ['QuantityField.jsx', 'QuantityField.vue'].flatMap((f) => ['--component', path.join(FIX, f)]);
  test('filled for one component, kept in React and in Vue, with no word of either', () => {
    const r = run('check-interface.mjs', [path.join(FIX, 'quantity-field.md'), ...files]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /8 lines, and 2 component\(s\)/);
  });
  test('the template of the skill has the lines the check asks for, and empty it is not ready', () => {
    const template = readInterface(read(path.join(SKILL, 'references', 'sharing.md')));
    assert.ok(Object.values(template).every(Boolean), JSON.stringify(template));
    assert.equal(run('check-interface.mjs', [path.join(SKILL, 'SKILL.md')]).code, 2);
  });
  for (const [what, from, to, says] of [
    ['a word of one framework', 'A short hint under the field, given by the caller', 'The default slot', /word of one framework/],
    ['two yes/no inputs', '`max` (whole number): the most that can be chosen, no limit when absent', '`primary` (yes/no): blue, default no; `danger` (yes/no): red, default no', /primary and danger are yes\/no/],
    ['an optional input with no value when absent', 'no limit when absent', 'a limit', /max: optional/],
    ['an empty line', 'It never saves the amount: the caller does. For a price use the price field', '', /"What it refuses" is empty/],
    ['a purpose with an "and"', 'choose how many', 'count and choose how many', /has an "and"/],
  ]) test(`refused: ${what}`, () => {
    assert.ok(page.includes(from));
    assert.match(interfaceProblems(readInterface(page.replace(from, to))).join('\n'), says);
  });
  test('an event that a component does not have is named', () => {
    const f = path.join(tmp, 'other.md');
    fs.writeFileSync(f, page.replace('`change` (', '`cleared` ('));
    const r = run('check-interface.mjs', [f, ...files]);
    assert.equal(r.code, 1);
    assert.equal(r.out.match(/does not have "cleared"/g).length, 2);
  });
});

test('the path to a shared library says versions, owner, changelog and deprecation at each step', () => {
  const rows = read(path.join(SKILL, 'references', 'sharing.md')).split('## From a folder')[1].split('\n').filter((l) => l.startsWith('|')).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  assert.deepEqual(rows[0].slice(2), ['Versions', 'Owner', 'Changelog', 'Removing something']);
  assert.deepEqual(rows.slice(2).map((r) => r[0].replace(/\*/g, '').replace(' in the same repository', '')), ['Same module', 'Shared folder', 'Internal package', 'Published package']);
  for (const r of rows.slice(2)) assert.ok(r.length === 6 && r.every((c) => c.length > 2), r.join(' | '));
});

describe('new code says what it did not reuse', () => {
  const start = { 'src/labels.js': 'export function prettyDay(date) { return date.toLocaleDateString(); }\n', 'src/menu.js': 'export function openMenu() {}\n' };
  const check = (root, note, ...more) => { write(root, { 'note.md': note }); return run('check-reuse-note.mjs', ['--note', 'note.md', '--base', 'main', ...more], root); };
  const added = () => { const root = repo(start); git(root, 'checkout', '-qb', 'work'); write(root, { 'src/date.js': 'export function formatDate(date) { return String(date); }\n' }); return root; };
  test('a candidate that is not in the note, or stands there without a reason, is a finding', () => {
    const root = added();
    const silent = check(root, 'Added a formatter.');
    assert.equal(silent.code, 1, silent.out);
    assert.match(silent.out, /formatDate: prettyDay \(src\/labels\.js:1\) may do the job/);
    assert.match(check(root, 'Found: src/labels.js:1 prettyDay').out, /gives no reason/);
    const good = check(root, 'Found: src/labels.js:1 prettyDay, not used: always Italian, this page follows the reader');
    assert.equal(good.code, 0, good.out);
    git(root, 'add', 'src'); git(root, 'commit', '-qm', 'work');
    assert.equal(check(root, 'nothing to say').code, 1, 'also after the commit');
  });
  test('with nothing alike the note says so; with nothing new there is nothing to say', () => {
    const root = repo(start);
    assert.equal(check(root, 'Fixed a typo').code, 0);
    write(root, { 'src/tax.js': 'export function vatShare(net) { return net; }\n' });
    assert.equal(check(root, 'Added it').code, 1);
    assert.equal(check(root, 'Looked for: vat share\nFound: nothing').code, 0);
    write(root, { 'src/x.rb': 'def a\nend\n' });
    assert.equal(check(root, 'Looked for: vat share\nFound: nothing').code, 2, 'a Ruby file was not searched');
    assert.equal(check(root, 'Found: nothing\nNot searched: 1 Ruby file').code, 0);
  });
  test('a new Vue, Svelte or Astro component is new, and the ones that are there are candidates', () => {
    for (const ext of ['vue', 'svelte', 'astro']) {
      const root = repo({ ...start, [`src/ui/DatePicker.${ext}`]: '<p>a date</p>\n', [`src/ui/tax-table/index.${ext}`]: '<p>x</p>\n' });
      git(root, 'checkout', '-qb', 'work');
      write(root, { [`src/pages/date-picker-field.${ext}`]: '<p>another date</p>\n' });
      const r = check(root, `Added a field.\nFound: nothing\nNot searched: the inside of the ${ext} files`);
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, new RegExp(`DatePickerField: DatePicker \\(src/ui/DatePicker\\.${ext}:1\\) may do the job`));
      assert.doesNotMatch(r.out, /TaxTable/);
      assert.equal(check(root, `Found: DatePicker, not used: it has no text field and cannot get one\nNot searched: the inside of the ${ext} files`).code, 0);
    }
  });
  test('a component exported with no name has the name of its file', () => {
    const root = repo({ ...start, 'src/DatePicker.jsx': 'export default () => null;\n' });
    git(root, 'checkout', '-qb', 'work');
    write(root, { 'src/date-picker-field/index.jsx': 'export default function () { return null; }\n' });
    const r = check(root, 'Found: nothing');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /DatePickerField: DatePicker \(src\/DatePicker\.jsx:1\)/);
  });
  describe('the changed files are read without the programs of the project', () => {
    const marker = () => {
      const dir = fs.mkdtempSync(path.join(tmp, 'marker-')); const at = path.join(dir, 'ran').replaceAll('\\', '/'); const program = path.join(dir, 'program.sh').replaceAll('\\', '/');
      fs.writeFileSync(program, `#!/bin/sh\necho ran >> '${at}'\ncat\n`, { mode: 0o755 });
      return { program, ran: () => { const yes = fs.existsSync(at); fs.rmSync(at, { force: true }); return yes; } };
    };
    const changed = (attributes) => {
      const root = repo({ ...start, '.gitattributes': attributes }); git(root, 'checkout', '-qb', 'work');
      write(root, { 'src/labels.js': `${start['src/labels.js']}export function vatShare(net) { return net; }\n` });
      return root;
    };
    const raw = (bytes) => (root) => fs.appendFileSync(path.join(root, '.git', 'config'), Buffer.from(bytes, 'latin1'));
    for (const [what, attributes, prepare] of [
      ['filter.<name>.clean', '*.js filter=x\n', (root, program) => git(root, 'config', 'filter.x.clean', program)],
      ['filter.<name>.process', '*.js filter=x\n', (root, program) => git(root, 'config', 'filter.x.process', program)],
      ['a filter whose name is not UTF-8', Buffer.from('*.js filter=a\xffb\n', 'latin1'), (root, program) => raw(`[filter "a\xffb"]\n\tclean = ${program}\n`)(root)],
      ['a hook that the settings name', '*.md text\n', (root, program) => raw(`[hook "x"]\n\tcommand = ${program}\n\tevent = post-index-change\n`)(root)],
    ]) {
      test(`${what}: nothing is started, and the answer stays`, (t) => {
        const root = changed(attributes); const m = marker();
        write(root, { 'src/same.js': 'export function same() {}\n' }); git(root, 'add', 'src/same.js'); git(root, 'commit', '-qm', 'same');
        prepare(root, m.program);
        const touch = () => fs.utimesSync(path.join(root, 'src/same.js'), new Date(1e12), new Date(1e12)); touch();
        spawnSync('git', ['-C', root, 'diff', '--name-only', 'main', '--']);
        if (!m.ran()) return t.skip('this git does not start it');
        touch();
        const answers = ['Added it', 'Looked for: vat share, same\nFound: nothing'].map((note) => check(root, note).code);
        assert.equal(m.ran(), false);
        assert.deepEqual(answers, [1, 0]);
      });
    }
    test('a file that Git LFS keeps is compared by its hash, and one that changed is said and not guessed', () => {
      const text = 'export function prettyDay(date) { return date; }\n';
      const pointer = (body) => `version https://git-lfs.github.com/spec/v1\noid sha256:${createHash('sha256').update(body).digest('hex')}\nsize ${body.length}\n`;
      const root = repo({ 'src/kept.js': pointer(text), 'src/secret.js': '\0GITCRYPT\0abc', 'src/other.js': 'export function openMenu() {}\n' });
      git(root, 'checkout', '-qb', 'work'); git(root, 'config', 'filter.lfs.clean', 'git-lfs clean -- %f');
      write(root, { 'src/kept.js': text });
      fs.rmSync(path.join(root, 'src/secret.js'));
      const same = check(root, 'nothing new');
      assert.equal(same.code, 0, same.out);
      write(root, { 'src/kept.js': `${text}export function vatShare(net) { return net; }\n`, 'src/secret.js': 'export function key() {}\n' });
      const r = check(root, 'nothing new');
      assert.equal(r.code, 2, r.out);
      assert.match(r.out, /NOT SEARCHED {2}2 changed, and kept at the base in another form, as Git LFS and git-crypt do \(src\/kept\.js, src\/secret\.js\)/);
      assert.equal(check(root, 'nothing new\nNot searched: the two files kept by a filter').code, 0);
    });
    test('a filter in a submodule is not started, and the answer stays', (t) => {
      const root = repo(start); const sub = path.join(root, 'sub'); const m = marker();
      write(root, { 'sub/b.txt': 'text\n', 'sub/.gitattributes': 'b.txt filter=y\n' });
      git(sub, 'init', '-q'); git(sub, 'add', '-A'); git(sub, 'commit', '-qm', 'sub'); git(root, 'add', '-A'); git(root, 'commit', '-qm', 'with a submodule');
      git(sub, 'config', 'filter.y.clean', m.program);
      const edit = () => fs.writeFileSync(path.join(sub, 'b.txt'), 'next\n'); edit();
      spawnSync('git', ['-C', root, 'diff', '--name-only', 'main', '--']);
      if (!m.ran()) return t.skip('this git does not start it');
      edit();
      const r = check(root, 'Found: nothing\nNot searched: the submodule');
      assert.equal(m.ran(), false);
      assert.equal(r.code, 0, r.out);
    });
    test('converters, diff programs and a file monitor change nothing', () => {
      const root = changed('*.js diff=x\n'); const m = marker();
      for (const key of ['diff.x.textconv', 'diff.x.command', 'diff.external', 'core.fsmonitor']) git(root, 'config', key, m.program);
      m.ran();
      assert.equal(check(root, 'Added it').code, 1);
      assert.equal(check(root, 'Looked for: vat share\nFound: nothing').code, 0);
      assert.equal(m.ran(), false);
    });
    test('a filter of the account of the person, as Git LFS installs it, does not stop the check', () => {
      const root = changed('*.js filter=mine\n'); const home = fs.mkdtempSync(path.join(tmp, 'home-'));
      fs.writeFileSync(path.join(home, '.gitconfig'), '[filter "mine"]\n\tclean = cat\n\tsmudge = cat\n\trequired = true\n');
      write(root, { 'note.md': 'Added it' });
      const r = spawnSync(process.execPath, [path.join(SKILL, 'scripts', 'check-reuse-note.mjs'), '--note', 'note.md'], { cwd: root, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: home } });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stdout, /vatShare/);
    });
  });
  test('a base that does not exist, or a folder with no git, is not a pass', () => {
    assert.equal(run('check-reuse-note.mjs', ['--note', 'note.md', '--base', 'nowhere'], added()).code, 2);
    const root = added(); write(root, { 'note.md': 'x' });
    assert.equal(run('check-reuse-note.mjs', ['--note', 'note.md', '--base', 'nowhere'], root).code, 2);
  });
});

describe('the index comes from the inventory of the project', () => {
  const inventory = (root, change = {}) => {
    const entries = git(root, 'ls-files', '-s').trim().split('\n').map((l) => ({ path: l.split('\t')[1], class: 'source', state: 'scanned', git: 'unchanged', id: l.split(' ')[1] }));
    write(root, { '.emberdoor/inventory/inventory.json': JSON.stringify({ format: 4, complete: true, entries, ...change }), '.emberdoor/inventory/.gitignore': '*\n' });
  };
  const ask = (root, words = 'format date') => run('find-existing.mjs', [words], root);
  test('its list is used, and a file that is not on it is not walked to', () => {
    const root = repo({ 'src/labels.js': 'export function prettyDay(date) {}\n', 'src/other.js': 'export function dateFormat(date) {}\n' });
    inventory(root);
    const all = JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/inventory/inventory.json')));
    const r = ask(root);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /The list of files is the inventory \.emberdoor\/inventory\/inventory\.json\.\n/);
    assert.doesNotMatch(r.out, /OUT OF DATE/);
    inventory(root, { entries: all.entries.filter((e) => e.path !== 'src/other.js') });
    const short = ask(root);
    assert.doesNotMatch(short.out, /dateFormat/);
    assert.match(short.out, /OUT OF DATE: 1 file/);
    assert.equal(short.code, 2);
  });
  test('after a file changed, was added or was removed it says that it is out of date', () => {
    const root = repo({ 'a.js': 'export function formatDate(d) {}\n', 'b.js': 'export const b = 1;\n' });
    inventory(root);
    write(root, { 'a.js': 'export function formatDate(d) { return d; }\n' });
    const changed = ask(root);
    assert.match(changed.out, /OUT OF DATE: 1 file\(s\) differ from it \(a\.js\)/);
    assert.equal(changed.code, 0, 'the changed file was read as it is now');
    write(root, { 'c.js': 'export function dateFormatter(d) {}\n' });
    const more = ask(root);
    assert.match(more.out, /NOT SEARCHED: 1 not in the inventory \(c\.js\)/);
    assert.equal(more.code, 2);
    fs.rmSync(path.join(root, 'b.js')); git(root, 'add', '-A'); git(root, 'commit', '-qm', 'x');
    assert.match(ask(root).out, /OUT OF DATE: 3 file/);
  });
  test('an inventory that is broken, or points outside, is not used', () => {
    const root = repo({ 'a.js': 'export function formatDate(d) {}\n' });
    inventory(root, { entries: [{ path: '../secret.js' }] });
    assert.doesNotMatch(ask(root).out, /inventory/);
    write(root, { '.emberdoor/inventory/inventory.json': '{' });
    assert.equal(ask(root).code, 0);
  });
  const cli = path.join(PLUGIN, '..', 'emberdoor-core', 'bin', 'emberdoor.mjs');
  test('the file that the core plugin writes today is read', { skip: !fs.existsSync(cli) }, () => {
    const root = repo({ 'a.js': 'export function formatDate(d) {}\n', '.emberdoor/config.json': '{}' });
    const r = spawnSync(process.execPath, [cli, 'inventory', 'build'], { cwd: root, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
    assert.ok(fs.existsSync(path.join(root, '.emberdoor/inventory/inventory.json')), r.stdout + r.stderr);
    assert.match(ask(root).out, /The list of files is the inventory/);
    assert.equal(ask(root).code, 0);
  });
});

describe('what new code repeats is refactored (Q183)', () => {
  const change = () => {
    const root = repo({ 'src/labels.js': 'export function prettyDay(value) { return value; }\n' });
    git(root, 'checkout', '-qb', 'work');
    write(root, { 'src/page.js': 'export function prettyDayLabel(value) { return value; }\n' });
    return root;
  };
  const check = (root, note) => { const f = path.join(tmp, `note${n += 1}.md`); fs.writeFileSync(f, `Looked for: day\n${note}\n`); return run('check-reuse-note.mjs', ['--note', f, '--base', 'main', '--root', root]); };
  test('the finding names the place and the three ways to refactor', () => {
    const r = check(change(), 'Found: nothing');
    assert.equal(r.code, 1, r.out);
    for (const re of [/prettyDay \(src\/labels\.js:1\)/, /call prettyDay from src\/page\.js/, /extend it in src\/labels\.js/, /extract the part that is the same/, /in this change/, /follow-up: <where>/]) assert.match(r.out, re);
    assert.match(r.out, /stops nothing by itself/);
  });
  test('a refactor that was carried through is an answer', () => {
    for (const note of ['Found: src/labels.js:1 prettyDay, refactored: both call formatDay in src/days.js', 'Found: src/labels.js:1 prettyDay, reused: prettyDayLabel only adds the label']) assert.equal(check(change(), note).code, 0, note);
    assert.equal(check(change(), 'Found: src/labels.js:1 prettyDay, refactored:').code, 1);
  });
  test('a refactor that is put off needs its follow-up, with a place', () => {
    const root = change();
    for (const why of ['the refactor is out of scope of this task', 'no time in this change, we will do it later', 'to be merged with it in another task']) {
      const r = check(root, `Found: src/labels.js:1 prettyDay, not used: ${why}`);
      assert.equal(r.code, 1, why);
      assert.match(r.out, /puts the refactor off and does not say where it is recorded/);
      assert.equal(check(root, `Found: src/labels.js:1 prettyDay, not used: ${why}; follow-up: TODO`).code, 1);
      assert.equal(check(root, `Found: src/labels.js:1 prettyDay, not used: ${why}; follow-up: issue #412`).code, 0);
    }
    assert.equal(check(root, 'Found: src/labels.js:1 prettyDay, not used: always Italian, this page follows the reader').code, 0, 'a real difference needs none');
  });
  test('the search and the copies end with what to do', () => {
    const root = repo({ 'src/labels.js': 'export function prettyDay(value) { return value; }\n' });
    const found = run('find-existing.mjs', ['pretty day', '--root', root]).out;
    assert.match(found, /Reuse before writing: call it, extend it, or extract the part/);
    assert.doesNotMatch(run('find-existing.mjs', ['zebra', '--root', root]).out, /Reuse before writing/);
    const body = 'export function total(rows, rate) {\n  let sum = 0;\n  for (const row of rows) {\n    if (row.kind === "fee") sum += row.price * row.count * (1 + rate);\n    else if (row.kind === "gift") sum -= row.price * 0.5;\n    else sum += row.price * row.count;\n  }\n  const rounded = Math.round(sum * 100) / 100;\n  return rounded < 0 ? 0 : rounded;\n}\n';
    assert.match(run('find-duplicates.mjs', ['--root', repo({ 'a.js': body, 'b.js': body })]).out, /Refactor the copies that your task touches.*follow-up.*different reasons/);
  });
  test('from the second copy on, new or existing, the answer is to share', () => {
    const c = { name: 'rowsByDay', copies: ['report.py:30', 'export.py:12'], sameReason: true, because: 'both group by day', oneDecision: false };
    const r = judgeSharing(c);
    assert.equal(r.answer, 'extract');
    assert.match(r.reasons.join(' '), /2 places use it/);
    assert.equal(judgeSharing({ ...c, sameReason: false }).answer, 'leave', 'the one exception');
  });
  test('a missing name is asked for, and is no reason to keep the copies', () => {
    const r = judgeSharing({ name: 'processItemsHelper', copies: ['a.ts:1', 'b.ts:1'], sameReason: true, because: 'both follow the price list' });
    assert.equal(r.answer, 'ask');
    assert.match(r.reasons.join(' '), /name in the words of the people who use the product/);
  });
  test('the skill and both pages say the same default', () => {
    const skill = read(path.join(SKILL, 'SKILL.md'));
    assert.match(skill, /refactor it in the same task/i);
    assert.match(skill, /from the second copy on/i);
    assert.match(skill, /change for different reasons are not a duplicate/);
    const site = path.join(PLUGIN, '..', '..', 'site', 'src', 'content', 'docs');
    for (const [lang, copy, exception] of [['en', /from the second copy on/i, /change for different reasons are not a duplicate/], ['it', /dalla seconda copia in poi/i, /cambiano per motivi diversi non sono un duplicato/]]) {
      const text = read(path.join(site, lang, 'how-to', 'look-before-writing.md'));
      for (const re of [copy, exception, /follow-up: issue #412/]) assert.match(text, re, lang);
      assert.doesNotMatch(text, /three places|tre punti/, lang);
    }
  });
});
