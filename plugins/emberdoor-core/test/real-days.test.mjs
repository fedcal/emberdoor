/**
 * A day that the calendar does not have is refused by every reader, and the message says which field and which value.
 * Date.parse takes 30 February for 2 March, so a check of the shape and of NaN alone lets it through.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validate as contributorErrors } from '../../../scripts/lib/contributors.mjs';
import { readList, sourceFiles } from '../../../scripts/lib/shared-files.mjs';
import { validateSurfaces } from '../../../scripts/lib/surfaces.mjs';
import { readKev } from '../../emberdoor-security/lib/snapshots.mjs';
import { isTimestamp } from '../lib/diagnose-facts.mjs';
import { validate } from '../lib/emberdoor.mjs';
import { loadRegistry } from '../lib/models.mjs';
import { findApproval, validateOutwardTools } from '../lib/outward-tools.mjs';
import { isDay } from '../lib/plain-values.mjs';
import { validateScales } from '../lib/scales.mjs';
import { loadConfig, loadSuppressions } from '../lib/scan/decisions.mjs';
import { scan } from '../lib/scan/engine.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const IMPOSSIBLE = ['2027-02-30', '2027-04-31', '2027-02-29', '2027-13-01', '2027-00-10', '2027-01-00'];
const REAL = ['2028-02-29', '2027-02-28', '2027-04-30', '2027-12-31'];
const BAD = '2027-02-30';

const made = [];
test.after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
function folder(files) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'real-days-')));
  made.push(dir);
  for (const [name, value] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), typeof value === 'string' ? value : JSON.stringify(value));
  }
  return dir;
}

test('isDay knows the months and the leap years', () => {
  assert.deepEqual(IMPOSSIBLE.filter(isDay), []);
  assert.deepEqual(REAL.filter((d) => !isDay(d)), []);
  assert.deepEqual([undefined, null, 20270228, '', '2027-2-3', '2027-02-28T00:00:00Z'].filter(isDay), []);
});

test('a contract refuses the day, alone and inside a date-time, and says the field and the value', () => {
  const check = (format, value) => validate({ type: 'object', properties: { when: { type: 'string', format } } }, { when: value });
  for (const day of IMPOSSIBLE) {
    assert.deepEqual(check('date', day), [`#/when: is not a valid date: "${day}"`]);
    assert.deepEqual(check('date-time', `${day}T10:00:00Z`), [`#/when: is not a valid date-time: "${day}T10:00:00Z"`]);
    assert.equal(check('date-time', `${day}T10:00:00+02:00`).length, 1);
  }
  for (const day of REAL) {
    assert.deepEqual(check('date', day), []);
    assert.deepEqual(check('date-time', `${day}T10:00:00.123Z`), []);
  }
});

test('a decision of the scan that ends on such a day stops it', () => {
  const file = (value) => path.join(folder({ 'scan.json': value }), 'scan.json');
  const entry = (expires) => ({ ruleId: 'x', reason: 'r', owner: 'o', fingerprint: 'f', expires });
  const says = (e) => /expires/.test(e.message) && e.message.includes(BAD);
  assert.throws(() => loadSuppressions(file({ version: 2, entries: [entry(BAD)] }), { today: '2027-01-10' }), says);
  assert.equal(loadSuppressions(file({ version: 2, entries: [entry('2027-02-28')] }), { today: '2027-01-10' }).length, 1);
  const rule = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/emberdoor-core/data/scan-rules.json'), 'utf8')).rules.find((r) => r.id !== 'secret-literal').id;
  assert.throws(() => loadConfig(file({ disable: [{ rule, reason: 'r', expires: BAD }] }), { today: '2027-01-10' }), says);
});

test('a baseline of the scan created on such a day says that its age is not known', () => {
  const report = (created) => {
    const root = folder({ 'scan-baseline.json': { version: 2, created, entries: [] } });
    return JSON.stringify(scan({ target: root, root, home: root, today: '2027-06-10', baselineFile: path.join(root, 'scan-baseline.json') }));
  };
  assert.ok(report(BAD).includes(`created on ${BAD}, which is not a day`));
  assert.doesNotMatch(report(BAD), /days old/);
  assert.match(report('2027-02-28'), /the baseline is 102 days old/);
  assert.match(report('2027-02-28T10:00:00Z'), /the baseline is 102 days old/);
});

test('data files and records with such a day are refused, with the field and the value', () => {
  const named = (problems, field) => assert.ok(problems.some((p) => p.includes(field) && p.includes(BAD)), `${field}: ${problems.join(' | ')}`);
  named(validateOutwardTools({ schema: 'outward-tools.v1', checkedOn: BAD, default: 'outward', servers: [] }), 'checkedOn');
  named(validateScales({ schema: 'scales.v1', source: 's', checkedOn: '2027-01-01', expires: BAD }), 'expires');
  named([loadRegistry(path.join(folder({ 'r.json': { models: [], aliases: {}, checkedOn: '2027-01-01', expires: BAD } }), 'r.json'), '2027-01-10').error], 'expires');
  named(contributorErrors({ schema: 'contributors.v1', people: [], automations: [], checkedOn: BAD }), 'checkedOn');
  named(validateSurfaces({ surfaces: [{}], reviewed: BAD, staleAfterDays: 1 }).errors, 'reviewed');
  const kev = (dateAdded) => readKev(Buffer.from(JSON.stringify({ count: 1, dateReleased: '2027-01-01', vulnerabilities: [{ cveID: 'CVE-2027-0001', dateAdded }] })));
  named([kev(BAD).error], 'dateAdded');
  assert.equal(kev('2027-02-28').ok, true);
  assert.equal(isTimestamp(`${BAD}T10:00:00Z`), false);
});

test('an approval that ends on such a day approves nothing', () => {
  const state = (expires) => findApproval({ approvals: [{ tool: 'send', preparer: 'Ada', approver: 'Bo', expires }] }, 'send', '2027-01-10').state;
  assert.equal(state(BAD), 'invalid');
  assert.equal(state('2027-02-28'), 'active');
});

const script = (plugin, name, ...before) => ({ file: `plugins/emberdoor-${plugin}/${name}`, before });
/** Every script that is told the day of its answer. */
const TOLD_THE_DAY = [
  ...['assumption-lint', 'benefits-lint', 'combination-lint', 'okr-lint', 'process-lint', 'programme-health', 'review-due'].map((n) => script('business', `scripts/${n}.mjs`)),
  script('economics', 'scripts/cost-base-lint.mjs'), script('procurement', 'scripts/sourcing-lint.mjs'),
  script('people', 'scripts/access-review.mjs', '--campaign', 'c'), script('data', 'scripts/readout.mjs', 'r.json', '--size'),
  script('sustainability', 'scripts/emissions-inventory.mjs', 'a.csv'), script('games', 'scripts/check-assets.mjs', '.'),
  script('mobile', 'scripts/check-android.mjs', '.'), script('sales', 'scripts/check-price-floor.mjs'), script('sales', 'scripts/check-pipeline.mjs'),
  script('support', 'scripts/check-knowledge-base.mjs'), script('standards', 'scripts/find-old-editions.mjs', '.'),
  script('tax', 'scripts/crossborder-facts-check.mjs'), script('accounting', 'scripts/check-close.mjs', '2027-01'), script('core', 'bin/emberdoor.mjs', 'register', 'check', 'obligations'),
  { ...script('core', 'bin/emberdoor.mjs', 'models', 'audit'), flag: '--today' }, { ...script('core', 'bin/emberdoor.mjs', 'scan'), flag: '--today' },
  { ...script('core', 'scripts/check-connectors.mjs'), flag: '--today' },
  { ...script('dev', 'skills/design-direction/scripts/check-look.mjs', '.'), flag: '--today' }, { ...script('dev', 'skills/design-direction/scripts/check-direction.mjs', 'direction.md'), flag: '--today' },
  { ...script('economics', 'skills/ai-spend-report/scripts/aggregate-events.mjs', '--root', '.'), flag: '--since' },
];

test('a script told such a day measures nothing, and says so', { timeout: 120_000 }, () => {
  const wrong = [];
  for (const { file, before, flag = '--on' } of TOLD_THE_DAY) {
    const cwd = folder({ '.emberdoor/config.json': {}, '.emberdoor/metrics/events.jsonl': '' });
    const r = spawnSync(process.execPath, [path.join(ROOT, file), ...before, flag, BAD], { cwd, encoding: 'utf8', timeout: 30_000 });
    const text = `${r.stdout}${r.stderr}`;
    if (r.status !== 2 || !text.split('\n').some((l) => l.includes(flag) && l.includes(BAD))) wrong.push(`${file} ${flag}: exit ${r.status}\n${text.slice(0, 400)}`);
  }
  assert.deepEqual(wrong, []);
});

const answer = (file, args, files) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'plugins', file), ...args], { cwd: folder({ '.emberdoor/config.json': {}, ...files }), encoding: 'utf8', timeout: 30_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
};

test('one suppression with such a day stops the whole scan with 2, and the scan says which value', () => {
  const entry = { ruleId: 'x', reason: 'r', owner: 'o', fingerprint: 'f', expires: BAD };
  const r = answer('emberdoor-core/bin/emberdoor.mjs', ['scan', '--path', '.', '--suppressions', 's.json'], { 's.json': { version: 2, entries: [entry] } });
  assert.equal(r.code, 2, r.text);
  assert.match(r.text, /expires.*2027-02-30.*not a day of the calendar/);
});

test('the message says what is wrong: the form is right and the day does not exist', () => {
  const direction = answer('emberdoor-dev/skills/design-direction/scripts/check-direction.mjs', ['direction.md', '--today', BAD], {});
  assert.match(direction.text, /"2027-02-30" is not a day of the calendar/);
  const offer = { id: 'spring', products: ['a'], kind: 'percent', value: 10, starts: '2027-02-01', ends: BAD, state: 'live' };
  const floor = answer('emberdoor-sales/scripts/check-price-floor.mjs', ['--on', '2027-02-10'], {
    '.emberdoor/registers/promotions.json': { register: 'promotions', rows: [offer] },
    '.emberdoor/registers/price-book.json': { register: 'price-book', rows: [{ id: 'p', product: 'a', currency: 'EUR', price: 10, floor: 1 }] },
  });
  assert.equal(floor.code, 2, floor.text);
  assert.match(floor.text, /promotions row 1 \(spring\).*: ends 2027-02-30 is not a day of the calendar/);
});

test('a long text in the place of a day is cut in the message', () => {
  const long = 'z'.repeat(5_000);
  const readout = answer('emberdoor-data/scripts/readout.mjs', ['r.json', '--size'], { 'r.json': { startOn: long, endOn: long } });
  const told = answer('emberdoor-data/scripts/readout.mjs', ['r.json', '--size', '--on', long], { 'r.json': {} });
  const view = (agent) => ({ agent, text: `The view of ${agent}`, claims: [{ text: 'c', excerpt: 'e' }], dissent: [] });
  const record = {
    brief: { question: 'q', options: ['a', 'b'], reversible: true, successMeasure: 'm' }, views: [view('x'), view('y')],
    synthesis: { text: 's', dissents: [] }, decision: { by: 'Ada', chosen: 'a', decidedOn: long, reviewOn: long, expectedResult: 'r' },
  };
  const lint = answer('emberdoor-business/scripts/deliberation-lint.mjs', ['d.json'], { 'd.json': record });
  for (const r of [readout, told, lint]) {
    assert.match(r.text, /z{20,60}…/, r.text.slice(0, 400));
    assert.doesNotMatch(r.text, /z{61}/);
  }
});

/** They read a day in another way and refuse an impossible one, or cannot carry a copy of plain-values.mjs. */
const OWN_READING = {
  'plugins/emberdoor-core/lib/emberdoor.mjs': 'isCalendarDate, the same test, until the branches that change this file are joined',
  'plugins/emberdoor-growth/hooks/guard-claims.mjs': 'a hook in one file; it refuses the day',
  'plugins/emberdoor-dev/skills/design-tokens/scripts/check-token-contrast.mjs': 'a project copies this file alone; it refuses the day',
  'site/scripts/lib/gen-util.mjs': 'the day git gives for a commit, not one that somebody writes',
};
/** A whole text that is a day, or a parse whose only question is "is it a number". */
const READS_A_DAY = /\/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/|Number\.isNaN\(Date\.parse\((?:v|s\??\.\w+)\)\)/;

test('no other file decides by itself what a day is', () => {
  const copies = new Set(Object.keys(readList(ROOT).list.sources).filter((f) => f.endsWith('/plain-values.mjs')).map((f) => path.posix.basename(f)));
  assert.equal(copies.size, 1);
  const found = [...sourceFiles(ROOT)].filter(([file, text]) => !copies.has(path.posix.basename(file)) && READS_A_DAY.test(text)).map(([file]) => file);
  assert.deepEqual(found.filter((f) => !Object.hasOwn(OWN_READING, f)), [], 'use isDay of plain-values.mjs');
});
