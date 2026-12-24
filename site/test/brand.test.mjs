// The check of the brand kit must fail for the right reason. Run: node --test site/test/brand.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { check } from '../scripts/make-brand.mjs';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'make-brand.mjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-')); const good = path.join(root, 'good'); const ICON = 'web/icon-180.png';
const broken = (name, act) => { const dir = path.join(root, name); fs.cpSync(good, dir, { recursive: true }); act(dir); return check(dir); };
const relist = (dir, change) => { const f = path.join(dir, 'manifest.json'); fs.writeFileSync(f, JSON.stringify(change(JSON.parse(fs.readFileSync(f, 'utf8'))))); };
before(() => execFileSync(process.execPath, [script, '--out', good]));
after(() => fs.rmSync(root, { recursive: true, force: true }));

test('a kit just made is whole', async () => assert.deepEqual(await check(good), []));
test('no kit at all is a failure', async () => assert.equal((await check(path.join(root, 'none'))).length, 1));
test('a missing file is named', async () => assert.deepEqual(await broken('missing', (d) => fs.rmSync(path.join(d, ICON))), [`${ICON}: missing`]));
test('a file that is not listed any more is named', async () => assert.deepEqual(await broken('unlisted', (d) => relist(d, (m) => ({ ...m, files: m.files.filter((f) => f.path !== ICON) }))), [`${ICON}: not in the kit`]));
test('an old kit is named', async () => assert.match((await broken('old', (d) => relist(d, (m) => ({ ...m, source: 'x' })))).join(), /^old:/));
test('a wrong size is named', async () => { const small = await sharp({ create: { width: 90, height: 90, channels: 4, background: '#000' } }).png().toBuffer(); assert.match((await broken('size', (d) => fs.writeFileSync(path.join(d, ICON), small))).join('|'), /changed after it was made\|.*90x90, expected 180x180/); });
test('a sheet with an old figure is named', async () => assert.match((await broken('figure', (d) => { const f = path.join(d, 'press/press-sheet.en.html'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/<td>\d+\.\d+\.\d+/, '<td>0.0.1')); })).join('|'), /its text or its figures are old/));
test('every picture has a yes or is listed as waiting for one', () => {
  const { files, waiting } = JSON.parse(fs.readFileSync(path.join(path.dirname(script), '../../brand/source/approved.json'), 'utf8'));
  const made = JSON.parse(fs.readFileSync(path.join(good, 'manifest.json'), 'utf8')).files.filter((f) => f.group !== 'Stampa');
  assert.deepEqual(made.map((f) => f.path).sort(), [...Object.keys(files), ...waiting].sort()); assert.deepEqual(made.filter((f) => waiting.includes(f.path) && f.approved), []);
});
