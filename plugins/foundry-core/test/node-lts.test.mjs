// Node support data and the documented-floor gate (ROADMAP M04).
// Every gate test builds a throwaway tree; the data-file tests read the real scripts/data/node-lts.json.
import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  DATA_REL, FLOOR_FILES, loadNodeLts, matrixOf, floorOf, parseFloorClaims, checkNodeFloor,
} from '../../../scripts/lib/node-lts.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const REAL = path.join(REPO, ...DATA_REL.split('/'));

const DATA = {
  source: 'https://github.com/nodejs/release',
  retrieved: '2026-11-30',
  expires: '2027-04-22',
  lines: [
    { node: '26', status: 'active', eol: '2029-04-30' },
    { node: '22', status: 'maintenance', eol: '2027-04-30' },
    { node: '24', status: 'maintenance', eol: '2028-04-30' },
  ],
  releasePolicy: { appliesFrom: '27', summary: 'Every line is promoted to LTS.' },
};

function tmp(prefix = 'node-lts-') {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}
function write(root, rel, body) {
  const full = path.join(root, ...rel.split('/'));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, typeof body === 'string' ? body : JSON.stringify(body));
}
/** A tree whose five required files all state the floor given. */
function tree({ data = DATA, floor = '22', overrides = {} } = {}) {
  const root = tmp();
  write(root, DATA_REL, data);
  const claim = {
    'README.md': `- Node.js **${floor}+** for the kernel.\n`,
    'README.it.md': `- Node.js **${floor}+** per il kernel.\n`,
    'AUTHORING.md': `All code is Node.js ≥ ${floor} using the standard library.\n`,
    'site/src/content/docs/en/reference/compatibility.md': `| Node.js | **${floor} or later** | kernel |\n`,
    'site/src/content/docs/it/reference/compatibility.md': `| Node.js | **${floor} o successiva** | kernel |\n`,
  };
  for (const [rel, body] of Object.entries({ ...claim, ...overrides })) if (body !== null) write(root, rel, body);
  return root;
}

test('the real data file is valid, read today, and lists the lines the roadmap names', () => {
  const data = loadNodeLts(REAL);
  assert.equal(data.retrieved, '2026-11-30');
  assert.deepEqual(data.lines.map((l) => l.node), ['22', '24', '26']);
  assert.equal(data.releasePolicy.appliesFrom, '27');
  assert.match(data.releasePolicy.summary, /Alpha/);
});

test('matrixOf sorts numerically (not lexically) and names the newest line', () => {
  const m = matrixOf({ lines: [{ node: '9' }, { node: '100' }, { node: '22' }] });
  assert.deepEqual(m.node, ['9', '22', '100']);
  assert.equal(m.newest, '100');
});

test('floorOf is the oldest supported line, whatever the order in the file', () => {
  assert.equal(floorOf(DATA), '22');
});

test('loadNodeLts names the field that is wrong', () => {
  const bad = (patch) => {
    const root = tmp();
    write(root, 'd.json', { ...DATA, ...patch });
    return () => loadNodeLts(path.join(root, 'd.json'));
  };
  assert.throws(bad({ retrieved: 'yesterday' }), /"retrieved" must be a YYYY-MM-DD date/);
  assert.throws(bad({ expires: '2027-13-40' }), /"expires" must be a YYYY-MM-DD date/);
  assert.throws(bad({ source: '' }), /"source" is required/);
  assert.throws(bad({ lines: [] }), /"lines" must be a non-empty array/);
  assert.throws(bad({ lines: [{ node: 'lts', status: 'active', eol: '2029-04-30' }] }), /must be a major version number/);
  assert.throws(bad({ lines: [{ node: '22', status: 'current', eol: '2027-04-30' }] }), /"status" must be one of/);
  assert.throws(bad({ lines: [{ node: '22', status: 'active', eol: 'soon' }] }), /"eol" must be a YYYY-MM-DD date/);
  assert.throws(bad({ lines: [DATA.lines[1], DATA.lines[1]] }), /line 22 is listed twice/);
  assert.throws(bad({ releasePolicy: {} }), /"releasePolicy" needs/);
  const notJson = tmp();
  write(notJson, 'd.json', '{ nope');
  assert.throws(() => loadNodeLts(path.join(notJson, 'd.json')), /cannot be read as JSON/);
});

test('node-matrix.mjs prints step outputs a workflow can feed to fromJSON', () => {
  const r = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'node-matrix.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = Object.fromEntries(r.stdout.trim().split(/\r?\n/).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  assert.deepEqual(JSON.parse(out.node), ['22', '24', '26']);
  assert.equal(out.newest, '26');
});

test('parseFloorClaims reads each documented form, and nothing else', () => {
  const text = [
    'Node.js **22+** for the kernel',
    'All code is Node.js ≥ 22 only',
    '| Node.js | **22 or later** | x |',
    '| Node.js | **22 o successiva** | x |',
    'Use Node.js 22 or later: CI',
    'If this prints anything below `v22`, stop',
    'Node 24 is the newest line and Node.js 26 is Active LTS',
  ].join('\n');
  const claims = parseFloorClaims(text);
  assert.deepEqual(claims.map((c) => [c.line, c.value]), [[1, '22'], [2, '22'], [3, '22'], [4, '22'], [5, '22'], [6, '22']]);
});

test('a documented floor equal to the oldest line is clean', () => {
  const r = checkNodeFloor({ root: tree(), today: '2026-11-30' });
  assert.equal(r.status, 'clean', JSON.stringify(r));
  assert.equal(r.floor, '22');
  assert.equal(r.claimsChecked, 5);
});

test('a floor that is lower than the oldest line is drift, and the message names file and line', () => {
  const r = checkNodeFloor({ root: tree({ overrides: { 'README.md': '# R\n\n- Node.js **20+** for the kernel.\n' } }), today: '2026-11-30' });
  assert.equal(r.status, 'drift');
  assert.match(r.errors[0], /^README\.md:3: "Node\.js \*\*20\+\*\*" says Node 20, the oldest supported line in scripts\/data\/node-lts\.json is 22/);
});

test('dropping the oldest line moves the floor, and every page that says 22 is then wrong', () => {
  const data = { ...DATA, lines: DATA.lines.filter((l) => l.node !== '22') };
  const r = checkNodeFloor({ root: tree({ data, floor: '22' }), today: '2026-11-30' });
  assert.equal(r.status, 'drift');
  assert.equal(r.floor, '24');
  assert.equal(r.errors.length, FLOOR_FILES.length);
});

test('the secondary pages (CONTRIBUTING, contributing guides) are checked when present', () => {
  const root = tree({ overrides: { 'CONTRIBUTING.md': 'Use Node.js 20 or later: CI runs.\n' } });
  const r = checkNodeFloor({ root, today: '2026-11-30' });
  assert.equal(r.status, 'drift');
  assert.match(r.errors[0], /^CONTRIBUTING\.md:1:/);
});

test('a required page that states no floor is unmeasured, not a pass', () => {
  const r = checkNodeFloor({ root: tree({ overrides: { 'AUTHORING.md': 'No floor here.\n' } }), today: '2026-11-30' });
  assert.equal(r.status, 'unmeasured');
  assert.match(r.unmeasured[0], /AUTHORING\.md: no statement of the Node floor was found/);
});

test('a missing required page is unmeasured', () => {
  const r = checkNodeFloor({ root: tree({ overrides: { 'README.it.md': null } }), today: '2026-11-30' });
  assert.equal(r.status, 'unmeasured');
  assert.match(r.unmeasured[0], /README\.it\.md is missing/);
});

test('an unreadable data file is unmeasured', () => {
  const root = tree();
  write(root, DATA_REL, '{ nope');
  const r = checkNodeFloor({ root, today: '2026-11-30' });
  assert.equal(r.status, 'unmeasured');
  assert.equal(r.floor, null);
});

test('expired data is drift: nobody has re-read the Node schedule', () => {
  const r = checkNodeFloor({ root: tree(), today: '2027-04-23' });
  assert.equal(r.status, 'drift');
  assert.match(r.errors[0], /expired on 2027-04-22/);
  assert.equal(checkNodeFloor({ root: tree(), today: '2027-04-22' }).status, 'clean', 'the expiry day itself is still valid');
});

test('the real repository documents the floor the data file implies', () => {
  const r = checkNodeFloor({ root: REPO, today: '2026-11-30' });
  assert.equal(r.status, 'clean', JSON.stringify(r, null, 2));
});
