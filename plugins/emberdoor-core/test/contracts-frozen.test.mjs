/** A published contract is never edited (fact-0003), the firm layer adds nothing to one (REQ-CONS-ORG-008), and only a marked one may change. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { EXPERIMENTAL_PREFIX, checkContractFreeze } from '../../../scripts/lib/contract-freeze.mjs';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const SCHEMAS = ['plugins', 'emberdoor-core', 'schemas'];
const PINS = ['plugins', 'emberdoor-core', 'test', 'fixtures', 'contract-hashes.json'];
/** A release that holds the contracts as they are here, so that only the hashes are looked at. */
const HERE = path.join(ROOT, ...SCHEMAS);
const released = (edit = (id, text) => text) => ({ tag: 'emberdoor-core--v9.9.9', contracts: new Map(fs.readdirSync(HERE).filter((f) => f.endsWith('.schema.json')).map((f) => [f.slice(0, -'.schema.json'.length), fs.readFileSync(path.join(HERE, f), 'utf8').replaceAll('\r\n', '\n')]).map(([id, text]) => [id, edit(id, text)])) });
const RELEASED = released();
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

/** A copy of the contracts and their hashes, changed by `edit({ read, write, pins })`. */
function copy(edit) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'freeze-'));
  made.push(root);
  fs.cpSync(path.join(ROOT, ...SCHEMAS), path.join(root, ...SCHEMAS), { recursive: true });
  fs.mkdirSync(path.dirname(path.join(root, ...PINS)), { recursive: true });
  fs.copyFileSync(path.join(ROOT, ...PINS), path.join(root, ...PINS));
  const file = (id) => path.join(root, ...SCHEMAS, `${id}.schema.json`);
  edit({
    file, pinFile: path.join(root, ...PINS),
    change: (id, fn) => { const d = JSON.parse(fs.readFileSync(file(id), 'utf8')); fs.writeFileSync(file(id), JSON.stringify(fn(d), null, 2)); },
    pins: (fn) => fs.writeFileSync(path.join(root, ...PINS), JSON.stringify(fn(JSON.parse(fs.readFileSync(path.join(root, ...PINS), 'utf8'))))),
  });
  return checkContractFreeze({ root, released: RELEASED });
}
const wider = (d) => ({ ...d, properties: { ...d.properties, more: { type: 'string' } } });

test('the contracts of this repository: every one is frozen or marked, and only two are marked', () => {
  const r = checkContractFreeze({ root: ROOT });
  // The clone of a test job in CI has no tag, and then it is not measured: the job that validates the assets has them.
  assert.deepEqual([r.status, r.errors, r.unmeasured], [r.released ? 'clean' : 'unmeasured', [], []]);
  assert.equal(Boolean(r.released), !r.notCompared);
  assert.ok(r.frozen >= 26, 'a hash is never taken away');
  assert.deepEqual(r.experimental, ['delivery-step.v1', 'promotion.v1']);
});

test('a change is refused in a frozen contract, and accepted in one that carries the mark', () => {
  for (const id of ['finding.v1', 'tenant.v2']) {
    const r = copy(({ change }) => change(id, wider));
    assert.equal(r.status, 'drift');
    assert.match(r.errors[0], new RegExp(`${id.replace('.', '\\.')}.*add a new version`));
  }
  assert.equal(copy(({ change }) => change('promotion.v1', wider)).status, 'clean');
});

test('the mark cannot be put on a frozen contract to change it, and a contract has to be one or the other', () => {
  const mark = (d) => ({ ...wider(d), description: `${EXPERIMENTAL_PREFIX} ${d.description}` });
  assert.equal(copy(({ change }) => change('finding.v1', mark)).status, 'drift');
  const unmarked = copy(({ change }) => change('promotion.v1', (d) => ({ ...d, description: d.description.replace(EXPERIMENTAL_PREFIX, '') })));
  assert.match(unmarked.errors.join(), /promotion\.v1.*neither frozen nor marked/);
  assert.match(copy(({ pins }) => pins((p) => ({ ...p, 'promotion.v1': '0'.repeat(64) }))).errors.join(), /promotion\.v1/);
  assert.match(copy(({ file }) => fs.rmSync(file('finding.v1'))).errors.join(), /finding\.v1.*gone/);
});

test('a contract and its hash edited together are refused, because the release still holds the other text', () => {
  const both = ({ change, file, pins }, id = 'finding.v1') => {
    change(id, wider);
    const hash = crypto.createHash('sha256').update(fs.readFileSync(file(id), 'utf8')).digest('hex');
    pins((p) => ({ ...p, [id]: hash }));
  };
  const r = copy(both);
  assert.equal(r.status, 'drift');
  assert.match(r.errors.join(), /finding\.v1 was released in emberdoor-core--v9\.9\.9 and has changed since/);
  // Taken away with its hash, it is still one that people have.
  const gone = copy(({ file, pins }) => { fs.rmSync(file('finding.v1')); pins(({ 'finding.v1': _, ...rest }) => rest); });
  assert.match(gone.errors.join(), /finding\.v1 was released in .* and is gone/);
  // The two with the mark promised nothing, in the release either.
  assert.equal(copy(({ change }) => change('promotion.v1', wider)).status, 'clean');
});

test('the release is read from its tag, and without one it is not measured, never clean', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'released-'));
  made.push(root);
  const git = (...args) => {
    const r = spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  for (const place of [SCHEMAS, PINS]) fs.cpSync(path.join(ROOT, ...place), path.join(root, ...place), { recursive: true });
  const said = () => { const r = checkContractFreeze({ root }); return [r.status, r.released, Boolean(r.notCompared)]; };
  assert.deepEqual(said(), ['unmeasured', null, true], 'no git');
  git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'one');
  assert.deepEqual(said(), ['unmeasured', null, true], 'no tag');
  git('tag', 'emberdoor-core--v0.9.0'); git('tag', 'emberdoor-core--v0.10.0'); git('tag', 'emberdoor-ai--v2.0.0');
  assert.deepEqual(said(), ['clean', 'emberdoor-core--v0.10.0', false]);
  const file = path.join(root, ...SCHEMAS, 'finding.v1.schema.json');
  fs.writeFileSync(file, `${fs.readFileSync(file, 'utf8')} `);
  fs.writeFileSync(path.join(root, ...PINS), JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(root, ...PINS), 'utf8')), 'finding.v1': crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') }));
  git('add', '-A'); git('commit', '-q', '-m', 'both at once');
  assert.deepEqual(said(), ['drift', 'emberdoor-core--v0.10.0', false]);
});

test('nothing to compare with is not clean', () => {
  assert.equal(copy(({ pinFile }) => fs.rmSync(pinFile)).status, 'unmeasured');
  assert.equal(copy(({ file }) => fs.writeFileSync(file('finding.v1'), '{')).status, 'drift');
  assert.equal(copy(({ file }) => fs.writeFileSync(file('promotion.v1'), '{')).status, 'unmeasured');
});
