/** `emberdoor platform` (ROADMAP M139): a fixture project whose platform is not Claude Code. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, tmpDir } from './scan-helpers.mjs';
import { project } from './inventory-helpers.mjs';
import { platformCommand, versionIn } from '../lib/platform/cli.mjs';

after(cleanup);

const CHANGELOG = `# Changelog

## 3.2.0

- \`render()\` is now built in.
  A second line of the same entry.
- The old flag is a note again, not an error.

## 3.1.0

- The old flag is now an error.

## 3.0.0

- First.
`;
const platform = (more = {}) => ({
  id: 'webkit', names: ['Webkit'],
  pinned: { file: 'package.json', after: '"webkit":' }, installed: { file: 'installed.txt' },
  checked: { file: 'CHECKED.md', after: 'checked on' }, changelog: { file: 'vendor-changelog.md' }, ...more,
});
const make = ({ checked = '3.0.0', changelog = CHANGELOG, installed = '3.2.0', platforms = [platform()] } = {}) => project({
  '.emberdoor/platforms.json': JSON.stringify({ platforms }),
  'package.json': '{ "dependencies": { "webkit": "3.2.0" } }\n',
  'installed.txt': `${installed}\n`,
  'CHECKED.md': `checked on ${checked}\n`,
  'vendor-changelog.md': changelog,
  'app.js': 'render();\n',
  'README.md': 'Needs Webkit 3.0.0.\nOn 2026-01-05 we measured Webkit 3.0.0.\n',
});
const call = (root, ...args) => {
  const out = [];
  const code = platformCommand(args, { root, out: (l) => out.push(l), errOut: (l) => out.push(l) });
  return { code, said: out.join('\n') };
};
const put = (root, rel, value) => { fs.writeFileSync(path.join(root, rel), JSON.stringify(value)); return rel; };

test('status prints four versions with their source, and exits 0, 1 or 2', () => {
  const same = call(make({ checked: '3.2.0' }), 'status');
  assert.equal(same.code, 0, same.said);
  for (const name of ['pinned', 'installed', 'last checked', 'newest']) assert.match(same.said, new RegExp(`${name} +3\\.2\\.0  \\(`));
  assert.equal(call(make(), 'status').code, 1);
  assert.equal(call(make({ platforms: [platform({ installed: { file: 'no.txt' } })] }), 'status').code, 2);
  assert.equal(call(make({ platforms: [] }), 'status').code, 2);
  assert.equal(call(make({ platforms: [platform({ installed: { program: 'sh' } })] }), 'status').code, 2);
});

test('delta records every entry once, word for word, with its line', () => {
  const root = make();
  const r = call(root, 'delta', 'webkit');
  assert.equal(r.code, 0, r.said);
  const record = JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/platform/webkit-3.0.0-3.2.0.json'), 'utf8'));
  assert.deepEqual(record.entries.map((e) => [e.id, e.line]), [['3.1.0#1', 11], ['3.2.0#1', 5], ['3.2.0#2', 7]]);
  assert.equal(record.entries[1].text, '- `render()` is now built in.\n  A second line of the same entry.');
});

test('a source cut short or with a missing version exits 2, names the gap and writes nothing', () => {
  for (const [changelog, gap] of [[CHANGELOG.slice(0, CHANGELOG.indexOf('## 3.0.0')), /3\.0\.0 is not in the source/], [CHANGELOG.replace(/## 3\.1\.0[^#]*/, ''), /3\.1\.x is missing/]]) {
    const root = make({ changelog });
    const r = call(root, 'delta', 'webkit');
    assert.equal(r.code, 2, r.said);
    assert.match(r.said, gap);
    assert.equal(fs.existsSync(path.join(root, '.emberdoor/platform')), false);
  }
});

test('a record file or folder that is a link is never written through', { skip: process.platform === 'win32' }, () => {
  for (const link of ['file', 'folder']) {
    const root = make();
    const outside = tmpDir('outside-');
    const victim = path.join(outside, 'victim');
    fs.writeFileSync(victim, 'keep me\n');
    if (link === 'file') {
      fs.mkdirSync(path.join(root, '.emberdoor/platform'));
      fs.symlinkSync(victim, path.join(root, '.emberdoor/platform/webkit-3.0.0-3.2.0.json'));
    } else fs.symlinkSync(outside, path.join(root, '.emberdoor/platform'));
    const r = call(root, 'delta', 'webkit');
    assert.equal(r.code, 2, `${link}: ${r.said}`);
    assert.deepEqual(fs.readdirSync(outside), ['victim']);
    assert.equal(fs.readFileSync(victim, 'utf8'), 'keep me\n');
  }
});

test('the check asks for a class, the exact text, a file, proof for native and the later word on a reversal', () => {
  const root = make();
  call(root, 'delta', 'webkit');
  const record = '.emberdoor/platform/webkit-3.0.0-3.2.0.json';
  const { entries } = JSON.parse(fs.readFileSync(path.join(root, record), 'utf8'));
  const [error, native, note] = entries;
  const good = {
    [error.id]: { class: 'documentation', quote: error.text, files: ['README.md'] },
    [native.id]: { class: 'native', quote: native.text, files: ['app.js'], action: 'removed', tests: { command: 'npm test', exit: 0, output: 'ok' } },
    [note.id]: { class: 'documentation', quote: note.text, files: ['README.md'], reverses: error.id },
  };
  const run = (classes) => call(root, 'check', record, put(root, 'classes.json', classes));
  const clean = run(good);
  assert.equal(clean.code, 0, clean.said);
  assert.match(clean.said, /reversed: 3\.1\.0#1 .*now an error.* by 3\.2\.0#2 .*note again/);
  const bad = (id, change) => run({ ...good, [id]: { ...good[id], ...change } });
  for (const [r, what] of [
    [bad(native.id, { class: undefined }), /no class/],
    [bad(native.id, { quote: 'render is built in' }), /not the text of the record/],
    [bad(native.id, { files: [] }), /names no file/],
    [bad(native.id, { tests: { command: 'npm test', exit: 1, output: 'x' } }), /tests did not pass/],
    [bad(native.id, { action: 'kept', tests: { command: 'npm test', exit: 1, output: 'x' } }), /failing test is not named/],
    [bad(error.id, { class: 'breaks' }), /reversed by 3\.2\.0#2, so its class must be documentation/],
  ]) { assert.equal(r.code, 1, r.said); assert.match(r.said, what); }
});

test('a statement needs a version, a date and what its basis needs', () => {
  const root = make();
  const base = { text: 't', version: '3.2.0', date: '2026-12-31' };
  const good = [{ ...base, basis: 'run', command: 'x', output: 'y' }, { ...base, basis: 'read', address: 'https://example.invalid/a' }, { ...base, basis: 'not verified', settle: 'run it' }];
  assert.equal(call(root, 'statements', put(root, 's.json', { statements: good })).code, 0);
  const r = call(root, 'statements', put(root, 's.json', { statements: [{ ...base, basis: 'run', command: 'x' }] }));
  assert.equal(r.code, 1);
  assert.match(r.said, /marked run with no command and output/);
  assert.equal(call(root, 'statements', put(root, 's.json', { statements: [] })).code, 2);
});

const record = '.emberdoor/platform/webkit-3.0.0-3.2.0.json';

test('delta keeps a whole item across a blank line and a code block, and names a doubled or missing version', () => {
  const root = make({ changelog: '## 3.2.0\n\n- one\n\n  still one\n\n  ```\n# not a heading\n## 3.1.5\n  ```\n- two\n\n## 3.0.0\n\n- first\n' });
  const r = call(root, 'delta', 'webkit');
  assert.equal(r.code, 2, r.said); // 3.1.x is missing, and the lines of the block are no release
  assert.doesNotMatch(r.said, /3\.1\.5/);
  const whole = make({ checked: '3.1.2', changelog: '## 3.2.0\n\n- one\n\n  still one\n\n  ```\n# not a heading\n## 3.1.5\n  ```\n- two\n\n## 3.1.2\n\n- first\n' });
  assert.equal(call(whole, 'delta', 'webkit').code, 0);
  const { entries } = JSON.parse(fs.readFileSync(path.join(whole, '.emberdoor/platform/webkit-3.1.2-3.2.0.json'), 'utf8'));
  assert.deepEqual(entries.map((e) => e.text), ['- one\n\n  still one\n\n  ```\n# not a heading\n## 3.1.5\n  ```', '- two']);
  for (const [changelog, gap] of [
    [CHANGELOG.replace('## 3.1.0', '## 3.1.1'), /3\.1\.0 is missing/],
    [`${CHANGELOG}\n## 3.1.0\n\n- again\n`, /3\.1\.0 is written twice/],
  ]) {
    const bad = call(make({ changelog }), 'delta', 'webkit');
    assert.equal(bad.code, 2, bad.said);
    assert.match(bad.said, gap);
  }
});

test('delta writes no record when an entry holds a credential', () => {
  const root = make({ changelog: CHANGELOG.replace('is now built in.', `token ghp_${'a1B2c3D4'.repeat(5).slice(0, 36)}`) });
  assert.equal(call(root, 'delta', 'webkit').code, 2);
  assert.equal(fs.existsSync(path.join(root, record)), false);
});

test('the check refuses a removed or altered entry, an unknown class, an absent file and a reversal that is none', () => {
  const root = make();
  call(root, 'delta', 'webkit');
  const whole = JSON.parse(fs.readFileSync(path.join(root, record), 'utf8'));
  const classes = Object.fromEntries(whole.entries.map((e) => [e.id, { class: 'documentation', quote: e.text, files: ['README.md'] }]));
  const run = (r, c) => call(root, 'check', put(root, 'record.json', r), put(root, 'classes.json', c));
  assert.equal(run(whole, classes).code, 0);
  const [first, second] = whole.entries;
  const change = (id, more) => ({ ...classes, [id]: { ...classes[id], ...more } });
  const native = { class: 'native', action: 'removed' };
  for (const [r, c, what] of [
    [{ ...whole, entries: [first] }, { [first.id]: classes[first.id] }, /is in the source and not in the record/],
    [{ ...whole, entries: whole.entries.map((e) => ({ ...e, text: `${e.text}!` })) }, classes, /text is not in/],
    [whole, change(first.id, { class: 'fine' }), /no class/],
    [whole, change(first.id, { files: ['no/such.js'] }), /not a file of the project/],
    [whole, change(first.id, { files: [''] }), /not a file of the project/],
    [whole, change(first.id, { reverses: second.id }), /an entry of an earlier version/],
    [whole, change(first.id, native), /needs the tests/],
  ]) {
    const got = run(r, c);
    assert.equal(got.code, 1, got.said);
    assert.match(got.said, what);
  }
});

test('the check takes the interval and the source from the project, not from the record', () => {
  const root = make();
  call(root, 'delta', 'webkit');
  const whole = JSON.parse(fs.readFileSync(path.join(root, record), 'utf8'));
  const kept = whole.entries.filter((e) => e.version === '3.2.0');
  const classes = put(root, 'classes.json', Object.fromEntries(kept.map((e) => [e.id, { class: 'not-relevant', quote: e.text }])));
  const short = call(root, 'check', put(root, 'record.json', { ...whole, from: '3.1.0', entries: kept }), classes);
  assert.equal(short.code, 1, short.said);
  assert.match(short.said, /the record starts after 3\.1\.0 and the project was last checked on 3\.0\.0/);
  assert.match(short.said, /3\.1\.0#1: is in the source and not in the record/);
  assert.equal(call(root, 'check', put(root, 'r2.json', { ...whole, platform: 'other' }), classes).code, 2);
});

test('a statement without its date, version, address or way to settle it is found', () => {
  const root = make();
  const base = { text: 't', version: '3.2.0', date: '2026-12-31', basis: 'not verified', settle: 'x' };
  for (const [change, what] of [[{ date: '' }, /no date/], [{ version: 'x' }, /no version/], [{ basis: 'read' }, /no address/], [{ settle: ' ' }, /would settle/]]) {
    const r = call(root, 'statements', put(root, 's.json', { statements: [{ ...base, ...change }] }));
    assert.equal(r.code, 1, r.said);
    assert.match(r.said, what);
  }
});

test('places finds a pin, a short version, a version before the name and a second one on a line', () => {
  const root = make({ platforms: [platform()] });
  fs.writeFileSync(path.join(root, 'README.md'), 'Webkit 3\nversion 3.0.0 of Webkit\nWebkit 3.2.0 replaces Webkit 3.0.0\nWebkit 2 is old\n');
  const r = call(root, 'places');
  assert.match(r.said, /package\.json:1 +3\.2\.0 +current/);
  assert.match(r.said, /README\.md:1 +3 +current/);
  assert.match(r.said, /README\.md:2 +3\.0\.0 +STALE/);
  assert.match(r.said, /README\.md:3 +3\.0\.0 +STALE/);
  assert.match(r.said, /README\.md:4 +2 +STALE/);
  const none = make({ platforms: [platform({ names: ['Nothing'] })] });
  assert.equal(call(none, 'places').code, 2);
});

test('the version of go and of swift is the language version', () => {
  assert.equal(versionIn('go', 'go version go1.26.0 darwin/arm64'), '1.26.0');
  assert.equal(versionIn('swift', 'swift-driver version: 1.148.6 Apple Swift version 6.4 (x)'), '6.4');
  assert.equal(versionIn('node', 'v22.1.0'), '22.1.0');
});

test('places reads a version however it follows the name', () => {
  const root = make({ platforms: [platform({ names: ['node'] })] });
  const lines = ['Needs Node 22.', 'FROM node:22-alpine', 'node-version: 22', 'Node version 22', 'Node.js 22', 'Node 22.x', 'Node (22)', '```word``` Node 22'];
  fs.writeFileSync(path.join(root, 'README.md'), `${lines.join('\n')}\n`);
  const r = call(root, 'places');
  lines.forEach((line, i) => assert.match(r.said, new RegExp(`README\\.md:${i + 1} +22 `), line));
});

test('a line that only starts with three backticks opens no block', () => {
  const root = make({ changelog: CHANGELOG.replace('- First.', '- First.\n```word``` is text') });
  const r = call(root, 'delta', 'webkit');
  assert.equal(r.code, 0, r.said);
  const spaced = make({ changelog: CHANGELOG.replace('## 3.1.0\n', '## 3.1.0\n```word``` is text\n') });
  assert.equal(call(spaced, 'delta', 'webkit').code, 0);
});

test('places lists each stated version as current, dated or stale', () => {
  const r = call(make(), 'places');
  assert.equal(r.code, 1, r.said);
  assert.match(r.said, /README\.md:1 +3\.0\.0 +STALE/);
  assert.match(r.said, /README\.md:2 +3\.0\.0 +dated, left as written/);
});
