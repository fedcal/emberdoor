/** The cut-over and the paved path (ROADMAP M115, REQ-CONS-TECH-020, -021, -022). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
function folder(files) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ops-')));
  made.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}
function run(script, cwd, ...args) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}.mjs`, import.meta.url)), ...args], { cwd, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}

const step = (kind) => ({ id: `do-${kind}`, kind, what: 'x' });
const timed = (kind, n) => ({ step: `do-${kind}`, startedAt: `2026-12-20T10:${n}0:00Z`, endedAt: `2026-12-20T10:${n}5:00Z` });
const ALL = ['cutover', 'verify', 'data-reconcile', 'rollback'];
const WAVE = { id: 'w1', movesData: true, steps: ALL.map(step), rehearsals: [{ steps: ALL.map(timed) }] };
const cutover = (change = {}, { days = 11, on = '2026-12-31' } = {}) => run('check-cutover', folder({ 'm.json': { waves: [{ ...WAVE, ...change }] }, '.emberdoor/config.json': days === null ? {} : { migration: { rehearsal: { maxAgeDays: days } } } }), 'm.json', '--on', on);
const only = (...kinds) => ({ steps: kinds.map(step), rehearsals: [{ steps: kinds.map(timed) }] });

test('a wave with its steps and a rehearsal inside the limit is 0, and prints how long it took', () => {
  const r = cutover();
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /w1: rehearsed in 35 minutes/);
  assert.equal(cutover({}, { on: '2027-01-01' }).code, 1, 'one day too old');
});

test('no verify, no reconciliation of moved data and no way back are findings that name the wave', () => {
  assert.match(cutover(only('cutover', 'data-reconcile', 'rollback')).text, /w1: has no verify step/);
  assert.match(cutover(only('cutover', 'verify', 'rollback')).text, /w1: moves data and has no data-reconcile/);
  assert.equal(cutover({ ...only('cutover', 'verify', 'rollback'), movesData: false }).code, 0);
  const oneWay = only('cutover', 'verify', 'data-reconcile');
  assert.equal(cutover(oneWay).code, 1);
  const said = { reason: 'the source is deleted', backup: 'backups/2026-12-30.tar', backupOn: '2026-12-30' };
  assert.equal(cutover({ ...oneWay, irreversible: said }).code, 0);
  assert.equal(cutover({ ...oneWay, irreversible: { ...said, backupOn: undefined } }).code, 1);
  assert.equal(cutover({ ...oneWay, irreversible: { ...said, backupOn: '2027-02-01' } }).code, 1, 'a backup that is not made yet');
});

test('a rehearsal without its rollback, and none at all, are findings; the newest rehearsal counts', () => {
  assert.match(cutover({ rehearsals: [{ steps: ['cutover', 'verify', 'data-reconcile'].map(timed) }] }).text, /rollback-not-rehearsed/);
  assert.match(cutover({ rehearsals: [] }).text, /never rehearsed/);
  const old = { steps: WAVE.rehearsals[0].steps.map((s) => ({ ...s, startedAt: s.startedAt.replace('2026-12', '2026-01'), endedAt: s.endedAt.replace('2026-12', '2026-01') })) };
  assert.equal(cutover({ rehearsals: [WAVE.rehearsals[0], old] }).code, 0);
});

test('a rehearsal on 30 February is not measured, and never read as 2 March', () => {
  const on = (date) => ({ rehearsals: [{ steps: WAVE.rehearsals[0].steps.map((s) => ({ ...s, startedAt: s.startedAt.replace(/^.{10}/, date), endedAt: s.endedAt.replace(/^.{10}/, date) })) }] });
  assert.equal(cutover(on('2026-03-02'), { on: '2026-03-03' }).code, 0);
  assert.equal(cutover(on('2026-02-30'), { on: '2026-03-03' }).code, 2);
});

test('no limit set, no plan, a time with no zone and an unknown step are 2', () => {
  assert.match(cutover({}, { days: null }).text, /how old may a rehearsal be/);
  assert.equal(cutover({}, { days: null }).code, 2);
  assert.equal(cutover({ rehearsals: [{ steps: [{ step: 'do-cutover', startedAt: '2026-12-20 10:00', endedAt: '2026-12-20 10:05' }] }] }).code, 2);
  assert.equal(cutover({ steps: [step('swap')] }).code, 2);
  assert.equal(cutover({ movesData: undefined }).code, 2);
  assert.equal(run('check-cutover', folder({}), 'none.json').code, 2);
});

const paved = ({ copy = 'FROM node\nUSER app\n', used = { version: 2 }, manifest = { version: 2, files: ['Dockerfile', '.github/ci.yml'] } } = {}) => {
  const dir = folder({ 'path/Dockerfile': 'FROM node\nUSER app\n', 'path/.github/ci.yml': 'on: push\n', ...(manifest ? { 'path/paved-path.json': manifest } : {}), 'shop/.github/ci.yml': 'on: push\n', ...(copy === null ? {} : { 'shop/Dockerfile': copy }), ...(used ? { 'shop/paved-path.used.json': used } : {}) });
  return run('check-paved-path', dir, '--provider', 'path', '--consumer', 'shop');
};

test('a second repository uses the path without edits: 0; an edited copy: 1 with the number of lines', () => {
  assert.equal(paved().code, 0, paved().text);
  const r = paved({ copy: 'FROM node\nUSER root\n' });
  assert.equal(r.code, 1);
  assert.match(r.text, /Dockerfile: 2 lines differ/);
  const said = paved({ copy: 'FROM node\nUSER root\n', used: { version: 2, deviations: [{ file: 'Dockerfile', reason: 'needs a port below 1024' }] } });
  assert.equal(said.code, 0);
  assert.match(said.text, /on purpose: needs a port/);
  assert.equal(paved({ copy: 'x', used: { version: 2, deviations: [{ file: 'Dockerfile' }] } }).code, 1, 'a deviation with no reason');
  assert.equal(paved({ copy: null }).code, 1);
  assert.equal(paved({ copy: 'FROM node\r\nUSER app\r\n' }).code, 1, 'other line endings are not the same bytes');
});

test('an older version is behind; with no manifest or no version nothing is compared', () => {
  assert.match(paved({ used: { version: 1 } }).text, /path-behind: version 1 is used, and 2/);
  assert.equal(paved({ used: { version: 1 } }).code, 1);
  assert.equal(paved({ manifest: null }).code, 2);
  assert.equal(paved({ used: null }).code, 2);
  assert.equal(paved({ used: { version: 3 } }).code, 2);
  assert.equal(paved({ manifest: { version: 2, files: ['../secret'] } }).code, 2);
});
