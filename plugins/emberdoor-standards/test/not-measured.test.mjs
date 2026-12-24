/** 0 means clean and all read. Whatever was not read is named, and the answer is 2. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { DAY, OLD, PLUGIN, SEARCH, catalogue, example, folder, git, search, searchIn, start } from './search.mjs';

const LIMIT = 16 * 1024 * 1024;
const says = (r, name) => assert.ok(r.unmeasured.some((u) => u.includes(name)), `${name} in ${JSON.stringify(r.unmeasured)}`);
const link = (t, target, at, type) => { try { fs.symlinkSync(target, at, type); return true; } catch { t.skip('this system refuses links'); return false; } };
const utf16 = (text, big) => {
  const bytes = Buffer.from(`\ufeff${text}`, 'utf16le');
  return big ? bytes.swap16() : bytes;
};

/* ------------------------------------------------------------ what was not read */

test('a text in UTF-16 is read, in both byte orders', () => {
  const r = search({ 'a.txt': utf16(OLD), 'b.txt': utf16(OLD, true) });
  assert.deepEqual([r.exit, r.findings.map((f) => f.file)], [1, ['a.txt', 'b.txt']]);
});

const PACKED = {
  'a Word or zip file': Buffer.from('PK\x03\x04\x14\x00\x00\x00policy', 'latin1'),
  'UTF-16 without its mark': Buffer.from(OLD, 'utf16le'),
  'a zero byte after the first 8000': Buffer.from(`${'a '.repeat(5000)}\x00${OLD.split('').join('\x00')}`),
  'a PDF with no zero byte': Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\nstream', 'latin1'),
  'a PDF in plain letters': Buffer.from('%PDF-1.4\nstream\nGar8,/ASCII85\nendstream'),
  'an RTF text': Buffer.from('{\\rtf1\\ansi EXAMPLE\\~1:2015}'),
};
for (const [what, bytes] of Object.entries(PACKED)) {
  test(`${what} -> 2, by name, also beside a good file`, () => {
    const r = search({ 'policy.bin': bytes, 'ok.md': 'ok' });
    assert.deepEqual([r.exit, r.read], [2, 1]);
    says(r, 'policy.bin');
  });
}

test('a text in an old 8-bit encoding is searched, and still named', () => {
  const r = search({ 'a.txt': Buffer.from(`\xe8 cos\xec. ${OLD}`, 'latin1') });
  assert.deepEqual([r.exit, r.findings.length], [2, 1]);
  says(r, 'a.txt');
});

test('a file git lists that is gone from the folder -> 2', () => {
  const root = folder({ 'x.md': OLD, 'ok.md': 'ok' });
  git(root, 'add', '.');
  fs.rmSync(path.join(root, 'x.md'));
  const r = searchIn(root);
  assert.equal(r.exit, 2);
  says(r, 'x.md');
});

test('a repository inside the project -> 2, by name', () => {
  const root = folder({ 'ok.md': 'ok', 'sub/x.md': OLD });
  git(root, 'init', '-q', 'sub');
  const r = searchIn(root);
  assert.equal(r.exit, 2);
  says(r, 'sub');
});

test('a named pipe is named and does not stop the search', (t) => {
  if (process.platform === 'win32') return t.skip('no named pipes in a folder');
  const root = folder({ 'ok.md': 'ok' });
  assert.equal(spawnSync('mkfifo', [path.join(root, 'pipe')]).status, 0);
  const r = searchIn(root, { timeout: 20_000 });
  assert.equal(r.exit, 2);
  says(r, 'pipe');
});

test('a folder that cannot be opened -> 2, by name', (t) => {
  if (process.platform === 'win32' || process.getuid() === 0) return t.skip('needs a folder this account cannot open');
  const root = folder({ 'ok.md': 'ok', 'locked/x.md': OLD });
  fs.chmodSync(path.join(root, 'locked'), 0);
  try {
    const r = searchIn(root);
    assert.equal(r.exit, 2);
    says(r, 'locked');
  } finally { fs.chmodSync(path.join(root, 'locked'), 0o700); }
});

test('every path given must hold a file', () => {
  const files = { 'docs/a.md': 'ok', 'policies/a.md': OLD };
  const r = search(files, { more: ['docs', 'policy'] });
  assert.equal(r.exit, 2);
  says(r, 'policy');
  assert.equal(search(files, { more: ['docs', '../'] }).exit, 2, 'above the project');
  assert.equal(search(files, { more: ['docs', ':!policies'] }).exit, 2, 'a path is a name, never a pattern');
});

test('a path given is read whole, also what git ignores in it', () => {
  const r = search({ '.gitignore': 'policies\n*.secret\n', 'docs/a.md': 'ok', 'docs/b.secret': OLD, 'policies/a.md': OLD }, { more: ['docs', 'policies'] });
  assert.deepEqual([r.exit, r.findings.map((f) => f.file)], [1, ['docs/b.secret', 'policies/a.md']]);
});

test('for the whole project, what git ignores is left out and said', () => {
  const root = folder({ '.gitignore': 'build\n', 'build/a.md': OLD, 'ok.md': 'ok' });
  const r = searchIn(root);
  assert.deepEqual([r.exit, r.leftOut], [0, ['build']]);
  assert.match(start(root).stdout.trim().split('\n').at(-1), /^2 files read .* outside the scope, not read: 1 that git ignores \(build\)/, 'the last line');
});

test('no file read is never 0', () => {
  assert.equal(search({}).exit, 2);
  assert.equal(search({ '.gitignore': '*\n', 'a.md': OLD }).exit, 2);
});

/* ------------------------------------------------------------ images */

const png = (more = '') => Buffer.from(`\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR\x00\x00\x00\x01${more}`, 'latin1');
const bmp = Buffer.from('BM\x1e\x00\x00\x00\x00\x00\x00\x00\x1a\x00\x00\x00\x0c\x00\x00\x00\x01\x00\x01\x00\x01\x00\x18\x00\x00\x00\xff\x00', 'latin1');
const IMAGES = {
  'a.png': png(), 'b.jpg': Buffer.from('\xff\xd8\xff\xe0\x00\x10JFIF\x00', 'latin1'), 'c.gif': Buffer.from('GIF89a\x01\x00\x01\x00', 'latin1'),
  'd.webp': Buffer.from('RIFF\x1a\x00\x00\x00WEBPVP8 ', 'latin1'), 'e.tif': Buffer.from('II*\x00\x08\x00\x00\x00', 'latin1'), 'f.bmp': bmp,
  'g.avif': Buffer.from('\x00\x00\x00\x1cftypavif\x00\x00\x00\x00', 'latin1'), 'h.ico': Buffer.from('\x00\x00\x01\x00\x01\x00\x10\x10\x00\x00', 'latin1'),
};

test('images are 2, and --allow images makes that 0 and still names them', () => {
  const root = folder({ ...IMAGES, 'ok.md': 'ok' });
  const plain = searchIn(root);
  assert.deepEqual([plain.exit, plain.unmeasured.length, plain.allowed], [2, 8, []]);
  assert.match(plain.unmeasured[0], /a\.png is an image.*--allow images/);
  const r = searchIn(root, { more: ['--allow', 'images'] });
  assert.deepEqual([r.exit, r.read, r.unmeasured, r.allowed], [0, 1, [], Object.keys(IMAGES)]);
  assert.match(start(root, { more: ['--allow', 'images'] }).stdout.trim().split('\n').at(-1), /allowed, not read: 8 images \(a\.png, /);
});

test('--allow images excuses images only, by what is in the file', () => {
  const more = ['--allow', 'images'];
  const packed = 'PK\x03\x04\x14\x00\x00\x00';
  assert.equal(search({ 'ok.md': 'ok', 'policy.png': Buffer.from(packed, 'latin1') }, { more }).exit, 2, 'another file with the name of an image');
  assert.equal(search({ 'ok.md': 'ok', 'a.png': png(packed) }, { more }).exit, 2, 'an image with a packed file in it');
  assert.equal(search({ 'ok.md': 'ok', 'a.png': png('%PDF-1.7') }, { more }).exit, 2, 'an image with a PDF in it');
  assert.equal(search({ 'ok.md': 'ok', 'image.bin': png() }, { more }).exit, 0, 'an image under any name');
  assert.equal(search({ 'ok.md': 'ok', 'a.txt': Buffer.from('BM caff\xe8', 'latin1') }, { more }).exit, 2, 'a text that begins like one');
  assert.equal(search({ 'a.gif': `GIF89a ${OLD}` }, { more }).exit, 1, 'plain text is read, whatever it begins with');
  assert.equal(search({ 'a.png': png() }, { more }).exit, 2, 'no file was read at all');
});

test('--allow images never excuses a finding, and an unknown class is 2', () => {
  const more = ['--allow', 'images'];
  assert.equal(search({ 'a.md': OLD, 'a.png': png() }, { more }).exit, 1);
  assert.equal(search({ 'ok.md': 'ok', 'a.png': png(`\x00tEXt${OLD}`) }, { more }).exit, 1, 'a citation inside the image');
  for (const wrong of ['pictures', 'images,pdf', '']) assert.equal(search({ 'ok.md': 'ok' }, { more: ['--allow', wrong] }).exit, 2, wrong);
});

/* ------------------------------------------------------------ outside the project */

test('a link to a file is read inside the project, and refused when it leads outside', (t) => {
  const outside = folder({ 'out.txt': OLD }, { git: false });
  const root = folder({ 'ok.md': 'ok', 'real.md': OLD });
  if (!link(t, path.join(root, 'real.md'), path.join(root, 'in.md'), 'file')) return;
  assert.deepEqual(searchIn(root).findings.map((f) => f.file), ['in.md', 'real.md']);
  link(t, path.join(outside, 'out.txt'), path.join(root, 'out.md'), 'file');
  const r = searchIn(root);
  assert.deepEqual([r.exit, r.findings.length], [2, 2]);
  says(r, 'out.md');
});

test('a folder that is now a link to the outside is not followed', (t) => {
  const outside = folder({ 'secret.txt': OLD }, { git: false });
  const root = folder({ 'ok.md': 'ok', 'docs/secret.txt': 'x' });
  git(root, 'add', '.');
  fs.rmSync(path.join(root, 'docs'), { recursive: true });
  if (!link(t, outside, path.join(root, 'docs'), 'junction')) return;
  const r = searchIn(root);
  assert.deepEqual([r.exit, r.findings], [2, []]);
  says(r, 'docs/secret.txt');
});

test('an index that names a file above the project does not get it read', () => {
  const root = folder({ 'inner/ok.md': 'ok', 'inner/ab_out.txt': 'x', 'out.txt': OLD }, { git: false });
  const inner = path.join(root, 'inner');
  git(inner, 'init', '-q');
  git(inner, 'add', 'ab_out.txt');
  fs.rmSync(path.join(inner, 'ab_out.txt'));
  const file = path.join(inner, '.git', 'index');
  const bytes = fs.readFileSync(file);
  bytes.write('../out.txt', bytes.indexOf('ab_out.txt'));
  createHash('sha1').update(bytes.subarray(0, -20)).digest().copy(bytes, bytes.length - 20);
  fs.writeFileSync(file, bytes);
  const r = searchIn(inner);
  assert.deepEqual([r.exit, r.findings], [2, []]);
  says(r, 'out.txt');
});

test('inside or outside is decided by whole folder names, with Windows separators and drives too', async () => {
  const { inside, nameInProject } = await import('../lib/files.mjs');
  const w = path.win32;
  assert.ok(inside('C:\\proj', 'C:\\proj\\docs\\a.md', w));
  assert.ok(inside('C:\\proj', 'c:\\PROJ\\..a.md', w), 'capitals do not matter there, and two points can begin a name');
  for (const out of ['C:\\proj-other\\a.md', 'C:\\a.md', 'D:\\proj\\a.md', '\\\\server\\share\\a.md', 'C:\\proj\\..\\a.md']) assert.ok(!inside('C:\\proj', out, w), out);
  assert.equal(nameInProject('C:\\proj', 'docs\\policies\\', w), 'docs/policies');
  assert.equal(nameInProject('C:\\proj', 'docs/policies', w), 'docs/policies');
  assert.equal(nameInProject('C:\\proj', '..\\other', w), null);
  assert.equal(nameInProject('C:\\proj', 'D:\\proj', w), null);
  assert.equal(nameInProject('/proj', 'a\\b', path.posix), 'a\\b', 'elsewhere that is one name');
  assert.ok(!inside('/proj', '/proj-other/a.md', path.posix));
});

/* ------------------------------------------------------------ size, time, crashes */

test('a file above the size limit is named, and the next one is still read', () => {
  const root = folder({ 'b.md': OLD, 'a.txt': '' });
  fs.truncateSync(path.join(root, 'a.txt'), LIMIT + 1);
  const r = searchIn(root);
  assert.deepEqual([r.exit, r.findings.map((f) => f.file)], [2, ['b.md']]);
  assert.match(r.unmeasured.join(), /a\.txt.*16 MB/);
});

test('a file made only of citations is read in time, on one line and on many', () => {
  for (const [end, wanted] of [[' ', 1], ['\n', 130_000]]) {
    const root = folder({ 'a.md': `EXAMPLE 1:2015${end}`.repeat(130_000) });
    const r = start(root, { more: ['--json'], timeout: 30_000 });
    assert.equal(r.signal, null, 'not stopped after 30 seconds');
    assert.equal(JSON.parse(r.stdout).findings.length, wanted);
  }
});

test('the words around a citation cannot make the search slow', () => {
  const beside = [' is   '.repeat(30), `${' '.repeat(230)}x`, ' ( , '.repeat(50), ` (${'('.repeat(100)}`, `${' that\n'.repeat(40)}withdrawnx`];
  const text = beside.map((b) => `EXAMPLE 1:2024${b}EXAMPLE 1:2015${b}\n\n`).join('').repeat(100);
  const r = start(folder({ 'a.md': text }), { more: ['--json'], timeout: 30_000 });
  assert.equal(r.signal, null, 'not stopped after 30 seconds');
  assert.equal(r.status, 1);
});

test('an error nobody expected is 2, never the 1 that means findings', () => {
  const root = folder({ 'ok.md': 'ok' });
  const broken = 'data:text/javascript,console.log = () => { throw new Error("the disk is full"); };';
  const r = spawnSync(process.execPath, ['--import', broken, SEARCH, '--root', root, '--catalogue', catalogue(example), '--on', DAY], { encoding: 'utf8' });
  assert.deepEqual([r.status, r.stderr], [2, 'could not measure: the disk is full\n']);
});

/* ------------------------------------------------------------ the list and the day */

const cites = { 'a.md': OLD };
const [current, old] = example;
const WRONG = {
  'a status written another way': [current, old, { ...old, id: 'x', status: 'Withdrawn' }],
  'no status': [current, old, { ...old, id: 'x', status: undefined }],
  'an entry that is not an object': [current, old, 'EXAMPLE 1:2015'],
  'a spelling that is a number': [current, { ...old, citedAs: ['EXAMPLE 1:1999', 1] }],
  'spellings that are not a list': [{ ...current, citedAs: 'EXAMPLE 1:2024' }, old],
  'two entries with one id': [current, old, { ...current, id: old.id }],
  'no id': [current, old, { ...old, id: undefined }],
  'a last day that is not a day': [current, { ...old, expires: 'never' }],
  'a last day that no calendar has': [current, { ...old, expires: '2027-02-30' }],
  'a last day without its zeros': [current, { ...old, expires: '2027-3-24' }],
  'no day it was read': [current, { ...old, source: undefined }],
  'a newer edition the list does not hold': [current, { ...old, replacedBy: 'example-1-2042' }],
};
for (const [what, rows] of Object.entries(WRONG)) {
  test(`the list: ${what} -> 2, and it says why`, () => {
    const r = search({ 'a.md': 'ok' }, { rows });
    assert.deepEqual([r.exit, r.unmeasured.length], [2, 1], JSON.stringify(r.unmeasured));
    assert.match(r.unmeasured[0], /^the catalogue, entry \d/);
  });
}

test('--on must be a real day, not before the list was read, and the day used is printed', () => {
  for (const on of ['2026-02-31', '2026-99-99', '2001-01-01', '2026-12-23']) assert.equal(search({ 'a.md': 'ok' }, { on }).exit, 2, on);
  assert.equal(search({ 'a.md': 'ok' }).on, DAY);
  assert.match(start(folder(cites)).stdout, /on 2026-12-24/);
});

/* ------------------------------------------------------------ what is printed */

test('no control or direction character reaches the terminal, from any source', () => {
  const bad = '\x1b[2J\x9b1m\u202e\u2066\x07';
  const unsafe = /(?!\n)[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u;
  const files = process.platform === 'win32' ? { 'a\u202e.md': OLD } : { [`a${bad}.md`]: OLD, [`b${bad}.bin`]: '\x00' };
  const rows = [{ ...current, citedAs: [`NEW${bad}`] }, old, { ...old, id: `n${bad}`, expires: '2026-12-25', citedAs: [`EXAMPLE${bad}`] }];
  const root = folder(files);
  const broken = path.join(folder({ 'c.json': `${bad}x` }, { git: false }), 'c.json');
  const outputs = [
    start(root, { rows, on: '2026-12-26' }), start(root, { rows, on: '2026-12-26', more: ['--json', '--all'] }),
    start(root, { more: [`--${bad}`, `no${bad}`] }), start(root, { more: ['--json', `--${bad}`, `no${bad}`] }),
    spawnSync(process.execPath, [SEARCH, '--root', root, '--catalogue', broken], { encoding: 'utf8' }),
  ];
  outputs.forEach((r, i) => {
    assert.equal(r.status, 2);
    assert.doesNotMatch(r.stdout + r.stderr, unsafe, `output ${i}`);
  });
  const named = JSON.parse(outputs[1].stdout).findings.map((f) => f.file);
  assert.ok(named.some((f) => Object.keys(files).includes(f.normalize('NFC'))), '--json keeps the true name, escaped');
});

test('an older edition that is not withdrawn is shown, also on a line that names the newer one', () => {
  const rows = [current, { ...old, status: 'newer-exists' }, { ...old, id: 'gone', citedAs: ['EXAMPLE 1:1999'] }];
  const r = search({ 'a.md': 'From EXAMPLE 1:2015 to EXAMPLE 1:2024.' }, { rows });
  assert.deepEqual([r.exit, r.newerExists.length], [0, 1]);
});

test('the list itself is not a finding, and that it was left out is said', () => {
  const root = folder({ 'ok.md': 'ok', 'list.json': JSON.stringify({ rows: example }) });
  const r = spawnSync(process.execPath, [SEARCH, '--root', root, '--catalogue', path.join(root, 'list.json'), '--on', DAY], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /list\.json/);
});

test('lib/printable.mjs, lib/safe-git.mjs and scripts/win-spawn.mjs are the same files as in emberdoor-core', () => {
  for (const file of ['lib/printable.mjs', 'lib/safe-git.mjs', 'scripts/win-spawn.mjs']) {
    assert.equal(fs.readFileSync(path.join(PLUGIN, file), 'utf8'), fs.readFileSync(path.join(PLUGIN, '..', 'emberdoor-core', file), 'utf8'), file);
  }
});
