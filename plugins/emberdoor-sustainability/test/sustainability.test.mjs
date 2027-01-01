/** REQ-CONS-STRAT-035 and -036: a target has a baseline, a factor has a dated source, and a gap stays a gap. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { description, project } from './helpers.mjs';

const [TOPIC] = description('materiality-topics.json').example;
const [TARGET] = description('reduction-targets.json').example;
const rules = (r) => r.findings.map((f) => f.rule);
const target = (patch) => project({ rows: { 'materiality-topics': [TOPIC], 'reduction-targets': [{ ...TARGET, ...patch }] } }).check('reduction-targets', '2027-01-10');

test('topics and targets: 0, 1 and 2', () => {
  assert.deepEqual([target({}).code, target({}).findings], [0, []]);
  const after = (patch) => rules(target({ by: '2027-01-05', actualOn: '2027-01-05', ...patch }));
  assert.deepEqual(after({ actual: 1200 }), ['target-missed-down'], 'the day passed and nothing changed');
  assert.deepEqual(after({ actual: 801 }), ['target-missed-down']);
  assert.deepEqual(after({ actual: 800 }), []);
  assert.deepEqual(after({ actual: 700, actualOn: '2027-01-04' }), ['measured-before-the-day']);
  assert.deepEqual(after({ direction: 'up', baseline: 10, target: 50, actual: 49 }), ['target-missed-up']);
  assert.deepEqual(rules(target({ direction: 'up' })), ['wrong-direction-up']);
  assert.equal(target({ baseline: undefined }).code, 1);
  assert.equal(target({ measuredBy: undefined }).code, 1);
  assert.deepEqual(rules(target({ by: '2027-01-09' })), ['target-day-passed']);
  assert.deepEqual(rules(target({ target: 1200 })), ['wrong-direction-down']);
  assert.equal(project({}).check('reduction-targets').code, 2);
  assert.equal(project({ rows: { 'materiality-topics': [{ ...TOPIC, evidence: undefined }] } }).check('materiality-topics').code, 1);
  assert.equal(project({}).check('materiality-topics').code, 2);
});

const FACTOR = { activity: 'Electricity', unit: 'kWh', kgCO2ePerUnit: 0.25, source: 'Example grid operator, table 1', retrieved: '2026-12-01', expires: '2027-06-30' };
const HEAD = 'activity,quantity,unit,period,source\n';
const ROW = 'electricity,1200,kWh,2026,bills\n';
const run = ({ csv = HEAD + ROW, factors = [FACTOR], on = '2026-12-31', config, argv = ['--factors', 'f.json'] } = {}) => project({ files: { 'a.csv': csv, ...(factors && { 'f.json': JSON.stringify({ factors }) }) }, config }).script('emissions-inventory.mjs', 'a.csv', '--on', on, ...argv);

test('a row inside the validity of its factor is computed, with the source and the day', () => {
  const r = run();
  assert.deepEqual([r.code, r.totalKgCO2e, r.partial, r.format], [0, 300, false, 'emissions-inventory.1']);
  assert.match(r.facts[0], /300\.000 kg CO2e {2}\(Example grid operator, table 1, read 2026-12-01\)/);
  assert.equal(run({ argv: [], config: { sustainability: { factorsFile: 'f.json' } } }).code, 0);
});

test('a unit with no factor leaves the total partial, and no average fills it', () => {
  const r = run({ csv: `${HEAD}${ROW}electricity,1.2,MWh,2026,bills\n` });
  assert.deepEqual([r.code, rules(r), r.partial, r.totalKgCO2e], [1, ['could-not-measure'], true, 300]);
  assert.match(r.facts.at(-1), /partial: 1 of 2 rows/);
});

test('an expired factor, one with no dated source, two for one activity', () => {
  assert.equal(run({ on: '2027-06-30' }).code, 0, 'the day it expires');
  assert.deepEqual(rules(run({ on: '2027-07-01' })), ['factor-expired']);
  assert.deepEqual(rules(run({ factors: [{ ...FACTOR, source: '' }] })), ['factor-without-source']);
  assert.deepEqual(rules(run({ factors: [{ ...FACTOR, retrieved: undefined }] })), ['factor-without-source']);
  assert.deepEqual(rules(run({ factors: [{ ...FACTOR, expires: '2027-02-31' }] })), ['factor-without-source']);
  assert.deepEqual(rules(run({ factors: [FACTOR, { ...FACTOR, kgCO2ePerUnit: 0.3 }] })), ['could-not-measure']);
});

test('Italian figures in an export with ";", and an amount that could be read two ways', () => {
  const it = run({ csv: 'activity;quantity;unit;period;source\nElectricity;1.200,50;kWh;2026;bollette\n' });
  assert.deepEqual([it.code, it.totalKgCO2e], [0, 300.125]);
  for (const q of ['1.200', '12.000']) assert.deepEqual(rules(run({ csv: `${HEAD}electricity,${q},kWh,2026,bills\n` })), ['could-not-measure'], q);
  assert.equal(run({ csv: `${HEAD}electricity,0.250,kWh,2026,bills\n` }).totalKgCO2e, 0.063);
  assert.deepEqual(rules(run({ csv: `${HEAD}electricity,-1200,kWh,2026,bills\n` })), ['could-not-measure']);
  assert.deepEqual(rules(run({ factors: [{ ...FACTOR, kgCO2ePerUnit: -0.25 }] })), ['factor-unreadable']);
  const twice = run({ csv: `${HEAD}${ROW}${ROW}` });
  assert.deepEqual([twice.code, rules(twice), twice.totalKgCO2e, twice.partial], [1, ['row-twice'], 300, true]);
  assert.deepEqual(rules(run({ csv: `${HEAD}electricity,"1.200,50",kWh,2026,bills\n` })), ['could-not-measure']);
});

test('no factors, no activity, no rows: 2, never 0', () => {
  assert.equal(run({ argv: [] }).code, 2);
  assert.equal(run({ factors: null }).code, 2);
  assert.equal(run({ csv: HEAD }).code, 2);
  assert.equal(run({ csv: 'a,b\n1,2\n' }).code, 2);
});
