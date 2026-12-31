/** The cost and the limit of an inventory (ROADMAP M138, REQ-ADOPT-025). */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpDir, cleanup, materialise } from './scan-helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
after(cleanup);
const HOME = tmpDir('size-home-');
const ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|CLAUDE_|EMBERDOOR_)/i.test(k))), HOME, USERPROFILE: HOME, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(HOME, 'none'),
  GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.invalid', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.invalid',
};
const run = (root, ...args) => {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: root, env: { ...ENV, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
function repository(inventory, names) {
  const root = materialise(tmpDir('size-'), { '.emberdoor/config.json': { inventory }, '.gitignore': '.emberdoor/\n', ...Object.fromEntries(names.map((n) => [n, `export const x = '${n}';\n`])) });
  for (const args of [['init', '-q'], ['add', '-A'], ['commit', '-qm', 'one']]) execFileSync('git', ['-C', root, ...args], { env: ENV });
  return root;
}
const stored = (root) => JSON.parse(fs.readFileSync(path.join(root, '.emberdoor', 'inventory', 'inventory.json'), 'utf8'));

test('over the configured limit the inventory is partial, and says which files it left out', () => {
  const names = Array.from({ length: 30 }, (_, i) => `src/f${String(i).padStart(2, '0')}.mjs`);
  const root = repository({ maxFiles: 5 }, names);
  const r = run(root, 'inventory', 'build');
  assert.equal(r.code, 2, r.err);
  assert.match(r.out, /^Partial: 26 files over the limit of 5 \(inventory\.maxFiles\) not opened/);
  assert.match(r.err, /src\/f04\.mjs comes after the limit of files; not opened/);
  assert.match(r.err, /and 6 more: .*inventory show files/);
  assert.match(r.err, /marked partial/);
  const inv = stored(root);
  assert.equal(inv.partial, true);
  assert.equal(inv.complete, false);
  assert.equal(inv.entries.length, 31);
  assert.equal(inv.counts.scanned, 5);
  assert.equal(inv.failures.length, 26);
  assert.match(r.out, /not complete/);
  const shown = run(root, 'inventory', 'show', 'files');
  assert.equal(shown.code, 2);
  assert.match(shown.err, /^Partial: 26 files/);
  assert.equal(shown.out.match(/comes after the limit of files/g).length, 26);
  assert.equal(run(root, 'inventory', 'status').code, 2);
});

test('one file over the limit for a file leaves the others counted: partial, with how many were left out', () => {
  const root = repository({ maxFileBytes: 200 }, ['a.mjs', 'b.mjs']);
  fs.writeFileSync(path.join(root, 'big.mjs'), `// ${'x'.repeat(400)}\n`);
  const r = run(root, 'inventory', 'build');
  assert.equal(r.code, 2);
  assert.match(r.out, /^Partial: 1 file larger than the limit of 200 bytes \(inventory\.maxFileBytes\) not read\. The figures below count the rest/);
  assert.match(r.out, /4 files: 3 scanned, 1 skipped/);
  assert.match(r.err, /big\.mjs is larger than the limit for one file/);
  assert.match(r.err, /marked partial/);
  assert.equal(stored(root).partial, true);
  assert.match(run(root, 'inventory', 'show', 'modules').err, /^Partial: 1 file larger/);
  assert.match(run(root, 'doctor').out, /inventory: partial, 1 file larger than the limit of 200 bytes/);
});

test('both limits, and a list of names cut short, are each counted', () => {
  const many = Array.from({ length: 6000 }, (_, i) => `export const n${i} = 1;`).join('\n');
  const root = repository({ maxFiles: 3, maxFileBytes: 200_000 }, ['c.mjs', 'd.mjs']);
  fs.writeFileSync(path.join(root, 'a.mjs'), `// ${'x'.repeat(300_000)}\n`);
  fs.writeFileSync(path.join(root, 'b.mjs'), many);
  const r = run(root, 'inventory', 'build');
  assert.equal(r.code, 2);
  assert.match(r.out, /^Partial: 1 file over the limit of 3 \(inventory\.maxFiles\) not opened; 1 file larger than .* not read; 1 file read, with a list of names cut short\./);
});

test('a file that only moved over or under the limit of files is not a change; a new one is named', () => {
  const root = repository({ maxFiles: 3 }, ['b.mjs', 'c.mjs', 'd.mjs']);
  assert.equal(run(root, 'inventory', 'build').code, 2);
  fs.writeFileSync(path.join(root, 'a.mjs'), 'export const a = 1;\n');
  const pushed = run(root, 'inventory', 'status');
  assert.equal(pushed.code, 1, pushed.out + pushed.err);
  assert.equal(pushed.out.trim(), 'added    a.mjs');
  fs.rmSync(path.join(root, 'a.mjs'));
  fs.rmSync(path.join(root, 'b.mjs'));
  const pulled = run(root, 'inventory', 'status');
  assert.equal(pulled.code, 1, pulled.out + pulled.err);
  assert.equal(pulled.out.trim(), 'changed  b.mjs');
});

test('at the limit the inventory is whole', () => {
  const root = repository({ maxFiles: 3 }, ['a.mjs', 'b.mjs']);
  assert.equal(run(root, 'inventory', 'build').code, 0);
  assert.equal(stored(root).partial, undefined);
  assert.equal(stored(root).complete, true);
  assert.equal(run(root, 'inventory', 'status').code, 0);
});

test('a limit that is not a whole number above 0 is refused', () => {
  const root = repository({ maxFiles: 0 }, ['a.mjs']);
  const r = run(root, 'inventory', 'build');
  assert.equal(r.code, 2);
  assert.match(r.err, /inventory\.maxFiles/);
});

test('the benchmark prints time, peak memory and size for each number of files asked for, with the date', () => {
  const root = tmpDir('size-bench-');
  const file = path.join(root, 'sizes.json');
  const r = run(root, 'bench', 'inventory', '--files', '20,220', '--out', file);
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /files +time ms +processor ms +peak memory MB +inventory MB/);
  const m = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.match(m.date, /^\d{4}-\d\d-\d\d$/);
  assert.deepEqual(m.sizes.map((s) => s.files), [20, 220]);
  for (const s of m.sizes) for (const key of ['ms', 'cpuMs', 'peakKb', 'inventoryBytes']) assert.ok(s[key] > 0, key);
  assert.ok(m.sizes[1].inventoryBytes > m.sizes[0].inventoryBytes);
  assert.ok(m.sizes[0].peakKb > 10_000 && m.sizes[0].peakKb < 4_000_000, `${m.sizes[0].peakKb} is not in kilobytes`);
});

test('with no size, or a wrong one, it measures nothing and exits 2', () => {
  const root = tmpDir('size-none-');
  for (const args of [[], ['--files', '0'], ['--files', '10,x'], ['--files']]) {
    const r = run(root, 'bench', 'inventory', ...args);
    assert.equal(r.code, 2);
    assert.match(r.err, /bench inventory|inventory --files/);
  }
});
