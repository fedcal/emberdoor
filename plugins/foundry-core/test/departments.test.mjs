/** The directory of departments against the plugins of this repository. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { departmentsCommand, directory } from '../lib/departments.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pluginsDir = path.dirname(CORE);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dept-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const doc = JSON.parse(fs.readFileSync(path.join(CORE, 'data', 'departments.json'), 'utf8'));
const withRows = (departments) => { const file = path.join(root, 'd.json'); fs.writeFileSync(file, JSON.stringify({ ...doc, departments })); return directory({ root, pluginsDir, enabled: null, source: true, file }).problems; };

test('every plugin has a department and every shipped department has a plugin', () => {
  assert.deepEqual(directory({ root, pluginsDir, enabled: null, source: true }).problems, []);
});

test('a missing plugin, a missing row, a plan with no milestone and an unknown contract are named', () => {
  const [core, ...rest] = doc.departments;
  assert.match(withRows([...doc.departments, { ...core, id: 'foundry-nothing' }]).join(), /foundry-nothing is listed as shipped, but there is no such plugin/);
  assert.match(withRows(rest).join(), /foundry-core is a plugin with no department/);
  assert.match(withRows([...doc.departments, { id: 'x', owner: 'o', line: 'firm', status: 'planned' }]).join(), /x is planned and names no milestone/);
  assert.match(withRows([{ ...core, emits: ['nothing.v9'] }, ...rest]).join(), /the contract nothing\.v9, which does not exist/);
});

test('a project adds its own department and cannot redefine one of ours', () => {
  const own = path.join(root, '.foundry', 'departments.json');
  fs.mkdirSync(path.dirname(own), { recursive: true });
  const put = (departments) => fs.writeFileSync(own, JSON.stringify({ departments }));
  const run = () => { const out = []; return { code: departmentsCommand([], { root, out: (s) => out.push(s), errOut: (s) => out.push(s) }), text: () => out.join('\n') }; };
  put([{ id: 'night-shift', owner: 'Ada', line: 'people' }]);
  const good = run();
  assert.equal(good.code, 0);
  assert.match(good.text(), /night-shift +yours/);
  put([{ id: 'foundry-dev', owner: 'Ada', line: 'people' }]);
  const bad = run();
  assert.equal(bad.code, 1);
  assert.match(bad.text(), /foundry-dev is one of our departments/);
  fs.writeFileSync(own, '{');
  assert.equal(run().code, 2);
});
