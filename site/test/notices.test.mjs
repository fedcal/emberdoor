// The licence notices of the packages whose code the site sends. Fixtures; the built site itself is read by `postbuild`.
// Run: node --test site/test/notices.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { noticeBlock, noticeOf, packageOf } from '../../scripts/lib/notices.mjs';
import { copiesIn, cratesOf, filesIn, headNotice, licenceText } from '../scripts/fetch-pagefind-notices.mjs';
import { PARTS } from '../scripts/lib/pagefind-parts.mjs';
import { originOf, shippedPackages } from '../scripts/lib/shipped.mjs';

const site = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = path.join(site, 'scripts', 'check-notices.mjs');
const temp = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notices-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const fill = (dir, files) => { for (const [name, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), typeof body === 'string' ? body : JSON.stringify(body)); } };

const foot = (lang) => `<footer><a href="/${lang}/project/notices/">x</a></footer>`;
const notices = (...all) => all.map((h) => `<h3 id="x">${h}</h3><pre>MIT</pre>`).join('');
const INSIDE = { pagefind: '2.0.0', parts: PARTS.map((name) => ({ name, version: '3.0.0', licence: 'MIT', text: 'Copyright A' })) };
const ALL = ['kit 1.0.0 (MIT)', 'pagefind 2.0.0 (MIT)', ...PARTS.map((name) => `${name} 3.0.0 (MIT)`)];
const GOOD = {
  'dist/en/index.html': foot('en'), 'dist/it/index.html': foot('it'),
  'dist/en/project/notices/index.html': notices(...ALL), 'dist/it/project/notices/index.html': notices(...ALL),
  'dist/_astro/page.js': 'x', 'dist/pagefind/pagefind.js': 'x',
  '.astro/shipped.json': { files: { '_astro/page.js': { packages: ['kit'], unknown: [] } }, styles: { packages: ['kit'], unknown: [] } },
  'package-lock.json': { packages: { '': {}, 'node_modules/kit': { version: '1.0.0' }, 'node_modules/pagefind': { version: '2.0.0' }, 'node_modules/kit/node_modules/inner': { version: '9.0.0' } } },
  'src/data/shipped-packages.json': [], 'src/data/pagefind-notices.json': INSIDE,
};
function check(t, files, ...args) {
  const dir = temp(t);
  fill(dir, files);
  const r = spawnSync(process.execPath, [CHECK, '--site', dir, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr, dir };
}

test('each shipped package has its notice in both languages: exit 0', (t) => {
  const r = check(t, GOOD);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /2 packages/);
});

test('a missing notice, one of another version, or no link at the foot: exit 1, by name', (t) => {
  const without = check(t, { ...GOOD, 'dist/it/project/notices/index.html': notices(ALL[0]) });
  assert.equal(without.code, 1);
  assert.match(without.out, /\/it\/project\/notices\/ has no notice of pagefind 2\.0\.0/);
  assert.equal(check(t, { ...GOOD, 'dist/en/project/notices/index.html': notices('kit 0.9.0 (MIT)', ...ALL.slice(1)) }).code, 1);
  assert.equal(check(t, { ...GOOD, 'dist/en/project/notices/index.html': notices('other-kit 1.0.0 (MIT)', ...ALL.slice(1)) }).code, 1);
  const unlinked = check(t, { ...GOOD, 'dist/en/index.html': '<a href="/en/project/notices/">x</a><footer></footer>' });
  assert.equal(unlinked.code, 1);
  assert.match(unlinked.out, /foot of \/en\//);
});

test('a part of Pagefind without a notice, in the data or on a page: exit 1, by name', (t) => {
  const without = (name) => ({ ...INSIDE, parts: INSIDE.parts.filter((p) => p.name !== name) });
  for (const name of PARTS) {
    const data = check(t, { ...GOOD, 'src/data/pagefind-notices.json': without(name) });
    assert.equal(data.code, 1, name);
    assert.ok(data.out.includes(`pagefind-notices.json has no notice of ${name}`), data.out);
  }
  const page = check(t, { ...GOOD, 'dist/it/project/notices/index.html': notices(...ALL.filter((h) => !h.startsWith('mark.js '))) });
  assert.equal(page.code, 1);
  assert.match(page.out, /\/it\/project\/notices\/ has no notice of mark\.js 3\.0\.0/);
  const empty = { ...INSIDE, parts: INSIDE.parts.map((p) => (p.name === 'fflate' ? { ...p, text: ' ' } : p)) };
  assert.match(check(t, { ...GOOD, 'src/data/pagefind-notices.json': empty }).out, /no notice of fflate/);
  assert.equal(check(t, { ...GOOD, 'src/data/pagefind-notices.json': { ...INSIDE, pagefind: '1.9.0' } }).code, 1);
});

test('a package that the files of the search name, and that the list does not have: exit 1', (t) => {
  const script = check(t, { ...GOOD, 'dist/pagefind/pagefind-highlight.js': '// node_modules/@new/kit/a.js\n// node_modules/mark.js/dist/mark.js' });
  assert.equal(script.code, 1);
  assert.match(script.out, /no notice of @new\/kit/);
  assert.doesNotMatch(script.out, /mark\.js/);
  const dir = temp(t);
  fill(dir, GOOD);
  fs.writeFileSync(path.join(dir, 'dist/pagefind/wasm.unknown.pagefind'), gzipSync(Buffer.from('\0/x/registry/src/index.crates.io-1/minicbor-2.3.1/src/a.rs\0/x/registry/src/index.crates.io-1/new-crate-0.1.0/src/b.rs')));
  const r = spawnSync(process.execPath, [CHECK, '--site', dir], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no notice of new-crate/);
  assert.doesNotMatch(r.stderr, /minicbor/);
});

test('code that nobody can account for: exit 1, and it is not written in the list', (t) => {
  for (const file of ['dist/_astro/late.js', 'dist/x/font.woff2']) {
    const r = check(t, { ...GOOD, [file]: 'x' });
    assert.equal(r.code, 1, file);
    assert.ok(r.out.includes(file.slice('dist/'.length)), r.out);
  }
  const strange = { ...GOOD, '.astro/shipped.json': { files: { '_astro/page.js': { packages: ['kit'], unknown: ['virtual:strange'] } }, styles: { packages: [], unknown: [] } } };
  const r = check(t, strange, '--write');
  assert.equal(r.code, 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(r.dir, 'src/data/shipped-packages.json'), 'utf8')), []);
});

test('--write puts down the packages found', (t) => {
  const r = check(t, GOOD, '--write');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(r.dir, 'src/data/shipped-packages.json'), 'utf8')), ['kit', 'pagefind']);
});

test('no build, no record of it, or a build where nothing was found: exit 2', (t) => {
  const { '.astro/shipped.json': _, ...unrecorded } = GOOD;
  assert.equal(check(t, unrecorded).code, 2);
  assert.equal(check(t, { 'package-lock.json': {} }).code, 2);
  assert.equal(check(t, { 'dist/en/index.html': foot('en'), '.astro/shipped.json': { files: {}, styles: { packages: [], unknown: [] } }, 'package-lock.json': { packages: {} } }).code, 2);
});

test('where a module comes from', () => {
  assert.deepEqual(originOf('/a/node_modules/@x/kit/dist/a.js?v=1'), { name: '@x/kit' });
  assert.deepEqual(originOf('C:\\a\\node_modules\\kit\\a.js'), { name: 'kit' });
  assert.equal(packageOf('/a/node_modules/kit/node_modules/inner/a.js'), 'inner');
  assert.deepEqual(originOf('\0virtual:starlight/pagefind-config'), { name: '@astrojs/starlight' });
  assert.deepEqual(originOf('\0vite/preload-helper.js'), { name: 'vite' });
  assert.deepEqual(originOf('/a/site/src/lib/look.ts'), { own: true });
  assert.deepEqual(originOf('C:\\a\\site\\src\\look.ts'), { own: true });
  assert.deepEqual(originOf('\0somebody:helper'), { unknown: 'somebody:helper' });
});

test('the record has what each browser file holds, without what the bundler dropped', (t) => {
  const root = temp(t);
  const { hooks } = shippedPackages({ root });
  let plugin;
  hooks['astro:config:setup']({ updateConfig: (c) => { [plugin] = c.vite.plugins; } });
  const chunk = { type: 'chunk', modules: { '/n/node_modules/kit/a.js': { renderedLength: 9 }, '/n/node_modules/unused/a.js': { renderedLength: 0 } } };
  const ids = (...all) => () => all.values();
  plugin.generateBundle.call({ environment: { name: 'client' }, getModuleIds: ids('/n/node_modules/looks/a.css') }, {}, { 'a.js': chunk });
  plugin.generateBundle.call({ environment: { name: 'prerender' }, getModuleIds: ids('/n/node_modules/server/a.js') }, {}, { 'server.js': chunk, 'b.css': { type: 'asset', originalFileNames: [] } });
  hooks['astro:build:done']();
  const record = JSON.parse(fs.readFileSync(path.join(root, '.astro/shipped.json'), 'utf8'));
  assert.deepEqual(Object.keys(record.files), ['a.js', 'b.css']);
  assert.deepEqual(record.files['a.js'].packages, ['kit']);
  assert.deepEqual(record.styles.packages, ['looks']);
});

test('a notice is the licence file, a folder of them, or what the package states', (t) => {
  const dir = temp(t);
  const pack = { name: 'kit', version: '1.0.0', license: 'MIT', author: { name: 'Ada Example' } };
  fill(dir, { 'file/package.json': pack, 'file/LICENSE.md': 'Copyright A\r\n```\nx\n```\n', 'folder/package.json': pack, 'folder/LICENSE/ONE': 'Copyright B', 'folder/LICENSE/TWO': 'Copyright C', 'none/package.json': pack, 'none/licences-list.js': 'x' });
  assert.equal(noticeOf(path.join(dir, 'file')).text, 'Copyright A\n```\nx\n```');
  assert.match(noticeBlock(noticeOf(path.join(dir, 'file'))), /^### kit 1\.0\.0 \(MIT\)\n\n````text\n/);
  assert.equal(noticeOf(path.join(dir, 'folder')).text, 'Copyright B\n\nCopyright C');
  assert.match(noticeOf(path.join(dir, 'none')).text, /no licence file.*licence MIT, author Ada Example/);
});

test('the check runs after every build', () => {
  const { scripts } = JSON.parse(fs.readFileSync(path.join(site, 'package.json'), 'utf8'));
  assert.match(scripts.postbuild, /check-notices\.mjs/);
});

test('a package is read without writing it: its licence file, or the notice at the head of its code', () => {
  const entry = (name, body) => {
    const head = Buffer.alloc(512);
    head.write(name, 0); head.write(body.length.toString(8).padStart(11, '0'), 124); head.write('0', 156);
    return Buffer.concat([head, Buffer.from(body.padEnd(Math.ceil(body.length / 512) * 512, '\0'))]);
  };
  const tgz = gzipSync(Buffer.concat([entry('kit-1/LICENSE-APACHE', 'Apache'), entry('kit-1/LICENSE-MIT', 'x'.repeat(600)), entry('kit-1/deep/LICENSE', 'not this'), Buffer.alloc(1024)]));
  const files = filesIn(tgz, () => true);
  assert.deepEqual(Object.keys(files), ['kit-1/LICENSE-APACHE', 'kit-1/LICENSE-MIT', 'kit-1/deep/LICENSE']);
  assert.equal(licenceText(files), 'x'.repeat(600));
  assert.equal(licenceText({ 'kit-1/deep/LICENSE': 'x' }), undefined);
  assert.equal(headNotice('/// words\n/**\n * MIT License\n *\n * Copyright (c) A\n */\ncode'), 'MIT License\n\nCopyright (c) A');
  assert.equal(headNotice('/** no notice */ fn copyright() {}'), undefined);
  assert.deepEqual(cratesOf('version = 4\n\n[[package]]\nname = "kit"\nversion = "1.0.0"\nchecksum = "ab"\n'), { kit: { version: '1.0.0', sha256: 'ab' } });
});

test('code copied by hand into Pagefind is found by its comment, and its own notice is no copy', () => {
  const files = { 'p-1/pagefind_web_js/lib/gz.js': '/* MIT License\n Copyright (c) A */', 'p-1/pagefind_ui/default/svelte/a.svelte': 'see https://github.com/somebody/kit', 'p-1/pagefind_web/src/lib.rs': 'the page is based on words' };
  assert.deepEqual(copiesIn(files), ['pagefind_ui/default/svelte/a.svelte', 'pagefind_web_js/lib/gz.js']);
  assert.equal(licenceText({ 'k-1/LICENSE-APACHE': 'a', 'k-1/LICENSE-MIT': 'm', 'k-1/LICENSE-UNICODE': 'u' }), 'm\n\nu', 'a licence that applies as well');
});

test('the notices of what Pagefind contains are for the Pagefind in use, and each one is there', () => {
  const json = (rel) => JSON.parse(fs.readFileSync(path.join(site, rel), 'utf8'));
  const { pagefind, parts } = json('src/data/pagefind-notices.json');
  assert.equal(pagefind, json('package-lock.json').packages['node_modules/pagefind'].version);
  assert.deepEqual(parts.map((p) => p.name).sort(), [...PARTS].sort());
  for (const p of parts) assert.ok(p.version && p.licence && p.from.startsWith('https://') && p.text.length > 500, p.name);
});
