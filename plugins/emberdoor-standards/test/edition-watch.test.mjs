/** The watch over the editions (M81). No network: the publishers are short files. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { loadPacks } from '../../emberdoor-core/lib/packs.mjs';
import { loadSchema, validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { comparePage } from '../lib/edition-watch.mjs';
import { PLUGIN, folder, json, read } from './search.mjs';

const REPO = path.resolve(PLUGIN, '..', '..');
const table = read(path.join(PLUGIN, 'data', 'standards-catalogue.json'));
const row = (id) => table.rows.find((r) => r.id === id);
const iso = (year, stage, published = `${year}-09-01`) => JSON.stringify({ reference: `ISO 9001:${year}`, supplementType: null, publicationDate: published, edition: 1, currentStage: stage });
const NOW = [iso(2015, 9599), iso(2026, 6060)];

/** The watch over ISO 9001 and WCAG, from saved files. `change` alters the rows. */
function watch({ lines = NOW, page = `<h1>WCAG ${row('w3c-wcag').edition.value}</h1>`, change = (r) => r, on = '2026-12-31', more = [] } = {}) {
  const files = { 'c.json': JSON.stringify({ ...table, rows: [row('iso-9001'), row('w3c-wcag')].map(change) }), 'iso.jsonl': `${lines.join('\n')}\n`, 'pages/readme.txt': 'x' };
  const dir = folder(page === null ? files : { ...files, 'pages/w3c-wcag.html': page }, { git: false });
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'edition-watch.mjs'), '--catalogue', path.join(dir, 'c.json'), '--iso', path.join(dir, 'iso.jsonl'), '--pages', path.join(dir, 'pages'), '--on', on, '--propose', path.join(dir, 'new'), '--json', ...more], { encoding: 'utf8', timeout: 60_000 });
  return { dir, exit: r.status, ...json(r), before: files['c.json'], after: fs.readFileSync(path.join(dir, 'c.json'), 'utf8') };
}

test('nothing is past its day on the shipped catalogue on the day it was read, and every row is looked at', () => {
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'edition-watch.mjs'), '--on', '2026-12-31', '--json'], { encoding: 'utf8', timeout: 60_000 });
  assert.equal(r.status, 0, r.stdout);
  assert.equal(json(r).rows, table.rows.length);
  assert.equal(json(r).packs, fs.readdirSync(path.join(PLUGIN, 'packs')).length);
});

test('the same editions as their publishers: 0', () => {
  const r = watch();
  assert.deepEqual([r.exit, r.findings, r.unmeasured, r.written], [0, [], [], []]);
});

test('a row past its day ends with 1, and so does one without a day', () => {
  const late = watch({ on: '2027-04-01' });
  assert.equal(late.exit, 1);
  assert.match(late.findings.join(), /iso-9001: had to be read again by 2027-03-31/);
  assert.equal(watch({ change: (r) => ({ ...r, expires: undefined }) }).exit, 1);
});

test('a page that cannot be read ends with 2, changes no row, and never says that the edition is current', () => {
  for (const r of [watch({ page: null }), watch({ lines: ['<html>Sorry</html>'] }), watch({ lines: [iso(2015, 9599)] })]) {
    assert.equal(r.exit, 2, JSON.stringify(r.findings));
    assert.equal(r.after, r.before);
    assert.doesNotMatch(JSON.stringify([r.findings, r.unmeasured, r.boundary]), /still current|up to date/i);
  }
  assert.match(watch({ page: '<h1>WCAG 3.0</h1>' }).findings.join(), /no longer names/, 'a page that names another edition is a finding');
});

test('a listing of versions shows a newer one, and an empty listing shows nothing', () => {
  const etsi = row('en-301549');
  const listing = (...v) => v.map((x) => `<a href="/${x}_60/">${x}_60</a>`).join('<br>');
  assert.deepEqual(comparePage(etsi, listing('03.02.01', '04.01.01')), {});
  assert.match(comparePage(etsi, listing('04.01.01', '04.02.01')).finding, /newest version in the listing is 04\.02\.01/);
  assert.match(comparePage(etsi, '<html></html>').why, /names no version/);
});

test('a draft of a new edition is not a new edition', () => assert.equal(watch({ lines: [...NOW, iso(2031, 4060, null)] }).exit, 0));

test('a new edition gives a second pack with ids of its own, and one signal for the owner', () => {
  const r = watch({ lines: [...NOW, iso(2031, 6060)] });
  assert.equal(r.exit, 1);
  assert.equal(r.after, r.before);
  assert.deepEqual(r.written, ['signals/iso-9001.json', 'packs/std-iso9001-2031.json']);
  const both = folder({}, { git: false });
  fs.copyFileSync(path.join(PLUGIN, 'packs', 'std-iso9001.json'), path.join(both, 'std-iso9001.json'));
  fs.copyFileSync(path.join(r.dir, 'new', 'packs', 'std-iso9001-2031.json'), path.join(both, 'std-iso9001-2031.json'));
  const { packs, problems } = loadPacks({ sources: [{ plugin: 'emberdoor-standards', root: PLUGIN, packsDir: both }] });
  assert.deepEqual(problems, []);
  assert.deepEqual(packs.map((p) => p.id).sort(), ['std-iso9001', 'std-iso9001-2031']);
  const ids = packs.flatMap((p) => p.controls.map((c) => c.controlId));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(packs.find((p) => p.id === 'std-iso9001-2031').controls.every((c) => /^std-iso9001-2031-/.test(c.controlId) && /^Not read against the edition 2031/.test(c.requirement)));
  const signals = fs.readdirSync(path.join(r.dir, 'new', 'signals'));
  assert.equal(signals.length, 1);
  const schemas = path.join(PLUGIN, '..', 'emberdoor-core', 'schemas');
  const signal = read(path.join(r.dir, 'new', 'signals', signals[0]));
  assert.deepEqual(validate(loadSchema('signal.v1', schemas).schema, signal, { schemaDir: schemas }), []);
  assert.equal(signal.suggestedOwner, row('iso-9001').owner.value);
});

test('the scheduled job reads the catalogue, holds no write token, and says so when it fails', () => {
  const text = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'lifecycle-refresh.yml'), 'utf8');
  const job = text.split(/^  standards:$/m)[1].split(/^  standards-say:$/m);
  assert.match(job[0], /run: node plugins\/emberdoor-standards\/scripts\/edition-watch\.mjs --online/);
  assert.doesNotMatch(job[0], /write|token/i);
  assert.match(job[1], /needs: standards\n\s+if: failure\(\)/);
});
