/** A published contract is never edited (fact-0003), the firm layer adds nothing to one (REQ-CONS-ORG-008), and only a marked one may change. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { EXPERIMENTAL_PREFIX, checkContractFreeze } from '../../../scripts/lib/contract-freeze.mjs';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const SCHEMAS = ['plugins', 'emberdoor-core', 'schemas'];
const PINS = ['plugins', 'emberdoor-core', 'test', 'fixtures', 'contract-hashes.json'];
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
  return checkContractFreeze({ root });
}
const wider = (d) => ({ ...d, properties: { ...d.properties, more: { type: 'string' } } });

test('the contracts of this repository: every one is frozen or marked, and only two are marked', () => {
  const r = checkContractFreeze({ root: ROOT });
  assert.deepEqual([r.status, r.errors, r.unmeasured], ['clean', [], []]);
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

test('nothing to compare with is not clean', () => {
  assert.equal(copy(({ pinFile }) => fs.rmSync(pinFile)).status, 'unmeasured');
  assert.equal(copy(({ file }) => fs.writeFileSync(file('finding.v1'), '{')).status, 'drift');
  assert.equal(copy(({ file }) => fs.writeFileSync(file('promotion.v1'), '{')).status, 'unmeasured');
});
