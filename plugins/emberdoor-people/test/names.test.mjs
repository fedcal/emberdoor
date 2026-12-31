// Review of 2026-12-24, M9: the files that name people are not passed while git would take them.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/check-names.mjs', import.meta.url));
const HOLDERS = '.emberdoor/registers/skill-holders.json';

// An empty file, not os.devNull: git on Windows cannot read its configuration from the null device.
const CONFIG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'people-gitconfig-'));
const EMPTY_CONFIG = path.join(CONFIG_DIR, 'gitconfig');
fs.writeFileSync(EMPTY_CONFIG, '');
after(() => fs.rmSync(CONFIG_DIR, { recursive: true, force: true }));

function project({ git = true, ignore, holders = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'people-'));
  fs.mkdirSync(path.join(root, '.emberdoor', 'registers'), { recursive: true });
  if (holders) fs.writeFileSync(path.join(root, HOLDERS), JSON.stringify({ rows: [{ id: 'mario-rossi', kind: 'person', notes: 'slow, 2/10' }] }));
  if (ignore) fs.writeFileSync(path.join(root, '.gitignore'), `${ignore}\n`);
  if (git) assert.equal(spawnSync('git', ['init', '-q'], { cwd: root }).status, 0);
  return root;
}
const run = (root) => {
  const r = spawnSync(process.execPath, [SCRIPT, '--root', root], { encoding: 'utf8', env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(root), GIT_CONFIG_GLOBAL: EMPTY_CONFIG } });
  return { status: r.status, out: r.stdout };
};

test('a file of people that git does not ignore is refused', () => {
  const r = run(project());
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /skill-holders\.json.*not ignored by git/);
});

test('ignored: 0, and it says what it cannot see', () => {
  const r = run(project({ ignore: '.emberdoor/registers/' }));
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /does not read ids or notes/);
  assert.match(r.out, /before anybody outside sees this file.*privacy review by emberdoor-legal:privacy-engineer/);
  assert.doesNotMatch(r.out, /mario|slow/);
});

test('without git, or with no file, nothing can be told: 2', () => {
  assert.equal(run(project({ git: false })).status, 2);
  assert.equal(run(project({ holders: false })).status, 2);
});

test('leavers and access decisions name people too; with no register there is nothing to flag', () => {
  for (const id of ['joiners-leavers', 'access-campaigns', 'access-decisions']) {
    const root = project({ holders: false });
    fs.writeFileSync(path.join(root, '.emberdoor', 'registers', `${id}.csv`), 'id\n');
    const r = run(root);
    assert.equal(r.status, 1, id);
    assert.match(r.out, /privacy review by emberdoor-legal:privacy-engineer/);
  }
  assert.doesNotMatch(run(project({ holders: false })).out, /privacy review/);
});
