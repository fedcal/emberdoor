/**
 * Every import between two modules of this repository finds its file and its names (scripts/lib/module-imports.mjs).
 * A name removed on one branch and imported on another gives a clean merge and a program that ends with exit 1,
 * the exit of a check that found something.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkModuleImports, readModule } from '../../../scripts/lib/module-imports.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const roots = [];
after(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));
const check = (files) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'imports-'));
  roots.push(root);
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, 'scripts', name)), { recursive: true });
    fs.writeFileSync(path.join(root, 'scripts', name), text);
  }
  return checkModuleImports({ root });
};

test('this repository: every import resolves', () => {
  const r = checkModuleImports({ root: REPO });
  assert.deepEqual([r.status, r.errors, r.unmeasured], ['clean', [], []]);
  assert.ok(r.importsChecked > 3_000, String(r.importsChecked));
});

test('a name that was removed, and a file that is gone, are named with the line that asks for them', () => {
  const user = "import fs from 'node:fs';\nimport { isDay, isText } from './lib/values.mjs';\nimport './lib/gone.mjs';\n";
  const r = check({ 'use.mjs': user, 'lib/values.mjs': 'export const isText = 1;\n' });
  assert.equal(r.status, 'drift');
  assert.equal(r.errors.length, 2);
  assert.match(r.errors[0], /^scripts\/use\.mjs:2 imports "isDay" from scripts\/lib\/values\.mjs, which does not export it/);
  assert.match(r.errors[1], /^scripts\/use\.mjs:3 imports scripts\/lib\/gone\.mjs, which does not exist/);
  assert.equal(check({ 'use.mjs': user.replace('isDay, ', '').replace(/.*gone.*\n/, ''), 'lib/values.mjs': 'export const isText = 1;\n' }).status, 'clean');
});

test('every way to export a name is understood, and an inner name is no export', () => {
  const m = readModule(`
    // export const inComment = 1;
    export const a = { inner: 1, x: [2, 3] }, b = (p, q) => p;
    export let c; export function d() { const no = 1; return no; } export async function e() {} export function* f() {}
    export class G {} const h = 1; export { h, h as i }; export const { j, k: l } = a; export default h;
    export * as m from './m.mjs'; export * from './n.mjs'; const text = \`export const \${'inText'} = 1\`;`);
  for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'G', 'h', 'i', 'j', 'l', 'default', 'm']) assert.ok(m.names.has(name), name);
  for (const name of ['inComment', 'inner', 'x', 'p', 'q', 'no', 'inText', 'text']) assert.ok(!m.names.has(name), name);
  assert.deepEqual(m.stars, ['./n.mjs']);
});

test('every way to import a name is checked', () => {
  const lib = { 'lib.mjs': 'export const there = 1;', 'star.mjs': "export * from './lib.mjs';", 'loop.mjs': "export * from './loop.mjs';" };
  const asks = (line) => check({ ...lib, 'use.mjs': line }).errors.length;
  for (const line of ["import { there } from './lib.mjs';", "import { there as x } from './star.mjs'", "import * as all from './lib.mjs';", "export { there } from './star.mjs';", "import { any } from 'a-package';", "// import { gone } from './lib.mjs';", "const t = \"import { gone } from './lib.mjs'\";"]) {
    assert.equal(asks(`${line}\nimport './lib.mjs';`), 0, line);
  }
  for (const line of ["import { gone } from './lib.mjs';", "import { gone as there } from './star.mjs';", "import it from './lib.mjs';", "import it, { there } from './star.mjs';", "export { gone as there } from './lib.mjs';", "import {\n  there,\n  gone,\n} from './lib.mjs';", "import { gone } from './loop.mjs';", "export * from './gone.mjs';"]) assert.equal(asks(line), 1, line);
});

test('nothing to read is not a pass', () => {
  assert.equal(check({ 'a.mjs': 'export const a = 1;' }).status, 'unmeasured');
});
