// validate-assets parses a workflow the way the Workflow tool runs it (#225): `meta` is exported and
// the rest is the body of an async function, so a top-level `return` is legal and `node --check`,
// which reads the file as a module, is the wrong check for it.
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const temps = [];
after(() => temps.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const HEAD = "export const meta = {\n  name: 'probe',\n  description: 'probe',\n}\n";

// An existing workflow is overwritten: an extra file would trip the gate on workflow counts.
/** Run the validator over a copy of the repository whose compliance-sweep workflow holds `body`. */
function validateWith(body) {
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'workflow-syntax-'));
  temps.push(dest);
  const skip = new Set(['.git', 'node_modules', 'dist', '.astro', 'worktrees']);
  fs.cpSync(REPO, dest, { recursive: true, filter: (src) => !skip.has(path.basename(src)) });
  fs.writeFileSync(path.join(dest, 'plugins', 'emberdoor-core', 'workflows', 'compliance-sweep.js'), HEAD + body);
  return spawnSync(process.execPath, [path.join(dest, 'scripts', 'validate-assets.mjs')], { cwd: dest, encoding: 'utf8' });
}

describe('workflow syntax', () => {
  test('a top-level return and await are accepted', () => {
    const r = validateWith("const x = await agent('a')\nif (!x) return { error: 'none' }\nreturn x\n");
    assert.equal(r.status, 0, r.stdout);
  });

  test('a workflow that does not parse fails the validator by name', () => {
    const r = validateWith('const = 1\n');
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /compliance-sweep\.js[\s\S]{0,200}does not parse/);
  });

  test('a workflow body is compiled, never run', () => {
    const r = validateWith("throw new Error('executed')\n");
    assert.equal(r.status, 0, r.stdout);
  });
});
