// ROADMAP M181: what needs a source is said once. emberdoor-marketing owns the file, emberdoor-growth has a copy made
// by scripts/sync-claim-rule.mjs, and a second copy anywhere else fails here.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { COPIES, OWNER, secondCopies } from '../../../scripts/lib/claim-rule-copies.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'sync-claim-rule.mjs');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

function checkout() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-claim-rule-'));
  made.push(root);
  for (const rel of [OWNER, ...COPIES]) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.copyFileSync(path.join(REPO, rel), path.join(root, rel));
  }
  return root;
}
const sync = (root, ...args) => spawnSync(process.execPath, [SCRIPT, '--root', root, ...args], { encoding: 'utf8' });

describe('the claim rule', () => {
  test('is one file, and its copies are the ones the script writes', () => {
    const r = spawnSync(process.execPath, [SCRIPT, '--check'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });

  test('an edited or a missing copy exits 1 and is written again', () => {
    const root = checkout();
    const copy = path.join(root, COPIES[0]);
    fs.appendFileSync(copy, '\n// edited\n');
    assert.equal(sync(root, '--check').status, 1);
    assert.match(fs.readFileSync(copy, 'utf8'), /edited/, '--check writes nothing');
    assert.equal(sync(root).status, 0);
    assert.equal(sync(root, '--check').status, 0);
    fs.rmSync(copy);
    assert.equal(sync(root, '--check').status, 1);
  });

  test('without the owner nothing can be compared', () => {
    const root = checkout();
    fs.rmSync(path.join(root, OWNER));
    assert.equal(sync(root, '--check').status, 2);
  });

  test('a second copy, whole, in part or written anew, is found and named', () => {
    const rule = fs.readFileSync(path.join(REPO, OWNER), 'utf8');
    const rating = rule.split('\n').find((l) => l.includes("['rating'"));
    const cases = { 'plugins/emberdoor-sales/lib/claims.mjs': rule, 'plugins/emberdoor-oss/scripts/part.mjs': `const RULES = [\n${rating}\n];\n`, 'desktop/scripts/own.mjs': 'const RATING = /\\d+ (?:stars?|stelle)/;\n' };
    for (const [rel, text] of Object.entries(cases)) {
      const root = checkout();
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), text);
      assert.deepEqual(secondCopies(root), [rel]);
      const r = sync(root, '--check');
      assert.equal(r.status, 1);
      assert.ok(r.stdout.includes(rel), r.stdout);
    }
  });

  test('every reader takes it from there', () => {
    for (const rel of ['plugins/emberdoor-marketing/lib/claims.mjs', 'plugins/emberdoor-marketing/scripts/check-image-set.mjs', 'plugins/emberdoor-growth/hooks/guard-claims.mjs', 'plugins/emberdoor-growth/skills/check-claim-sources/scripts/claims.mjs']) {
      assert.match(fs.readFileSync(path.join(REPO, rel), 'utf8'), /from '(?:\.\.?\/)+(?:lib\/)?claim-rule\.mjs'/, rel);
    }
  });
});
