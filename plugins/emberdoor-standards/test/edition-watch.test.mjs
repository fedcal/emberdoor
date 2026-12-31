/** The watch over the editions (M81). No network: the publishers are short files. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { loadPacks } from '../../emberdoor-core/lib/packs.mjs';
import { loadSchema, validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { compareTags, tagNames } from '../lib/edition-watch.mjs';
import { PLUGIN, folder, json, read } from './search.mjs';

const REPO = path.resolve(PLUGIN, '..', '..');
const table = read(path.join(PLUGIN, 'data', 'standards-catalogue.json'));
const row = (id) => table.rows.find((r) => r.id === id);
const iso = (year, stage, published = `${year}-09-01`) => JSON.stringify({ reference: `ISO 9001:${year}`, supplementType: null, publicationDate: published, edition: 1, currentStage: stage });
const NOW = [iso(2015, 9599), iso(2026, 6060)];

const tags = (...v) => JSON.stringify(v.map((x) => ({ ref: `refs/tags/${x}` })));
const names = (...v) => tagNames(tags(...v)).names;

/** The watch over ISO 9001, MASVS and SOC 2, from saved files. `change` alters the rows. */
function watch({ lines = NOW, text = tags('v2.0.0', 'v2.1.0'), change = (r) => r, on = '2026-12-31', more = [] } = {}) {
  const files = { 'c.json': JSON.stringify({ ...table, rows: [row('iso-9001'), row('owasp-masvs'), row('aicpa-soc2')].map(change) }), 'iso.jsonl': `${lines.join('\n')}\n`, 'tags/readme.md': 'x' };
  const dir = folder(text === null ? files : { ...files, 'tags/owasp-masvs.json': text }, { git: false });
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'edition-watch.mjs'), '--catalogue', path.join(dir, 'c.json'), '--iso', path.join(dir, 'iso.jsonl'), '--tags', path.join(dir, 'tags'), '--on', on, '--propose', path.join(dir, 'new'), '--json', ...more], { encoding: 'utf8', timeout: 60_000 });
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
  assert.match(late.findings.join(), /iso-9001: a person had to read it again by 2027-03-31/);
  assert.equal(watch({ change: (r) => ({ ...r, expires: undefined }) }).exit, 1);
});

test('a source that cannot be read ends with 2, changes no row, and never says that the edition is current', () => {
  for (const r of [watch({ text: null }), watch({ lines: ['<html>Sorry</html>'] }), watch({ lines: [iso(2015, 9599)] })]) {
    assert.equal(r.exit, 2, JSON.stringify(r.findings));
    assert.equal(r.after, r.before);
    assert.doesNotMatch(JSON.stringify([r.findings, r.unmeasured, r.boundary]), /still current|up to date/i);
  }
  assert.match(watch({ text: tags('v2.1.0', 'v3.0.0') }).findings.join(), /has the version 3\.0\.0, and the row holds 2\.1\.0/);
});

test('version tags: a patch of the same version, a draft and a date are nothing new; without our version nothing is known', () => {
  assert.deepEqual(compareTags(row('cyclonedx'), names('1.6', '1.7', '1.7.2')), {});
  assert.deepEqual(compareTags(row('slsa'), names('v1.1', 'v1.2', 'v1.3-rc1', 'v2021-04-21')), {});
  assert.deepEqual(compareTags(row('owasp-asvs'), names('latest', 'v4.0.3_release', 'v5.0.0_release')), {});
  assert.match(compareTags(row('cyclonedx'), names('1.7', '1.10')).finding, /has the version 1\.10/);
  for (const list of [[], names('1.6')]) assert.match(compareTags(row('cyclonedx'), list).why, /has no tag for 1\.7/);
  for (const text of ['', '<html>1.7 in 2026</html>']) assert.match(tagNames(text).why, /not a list of tags/);
});

test('no page of a publisher is opened: such a row is a reminder with a day and an address, for a person', () => {
  const r = watch();
  assert.deepEqual(r.reminders, [{ id: 'aicpa-soc2', by: '2027-03-31', read: table.sources['soc2-tsc'].url }]);
  assert.match(watch({ on: '2027-04-01' }).findings.join(), /aicpa-soc2: a person had to read it again by 2027-03-31, at https:/);
});

test('a day before the rows were read cannot be answered', () => assert.equal(watch({ on: '2020-01-01' }).exit, 2));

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
  const minutes = Number(/run: node plugins\/emberdoor-standards\/scripts\/edition-watch\.mjs --online --wait-minutes (\d+)$/m.exec(job[0])?.[1]);
  assert.ok(minutes >= 61, 'an hour, after which GitHub counts from the start');
  assert.ok(Number(/timeout-minutes: (\d+)/.exec(job[0])[1]) >= minutes + 20, 'the job outlives its longest wait');
  assert.match(job[1], /limits the calls.*says nothing about a standard/);
  assert.doesNotMatch(job[0], /write|token/i);
  assert.match(job[1], /needs: standards\n\s+if: failure\(\)/);
});
