/** `apply` checks everything, then writes (review findings H1, H5, H6, M2). */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, exists, git, inventory, normalise, planAndApply, project, read, tmp, write } from './normalise-helpers.mjs';

after(cleanup);
const POSIX = process.platform !== 'win32';
const DOC = 'Title\n=====\n\ntext\n';

test('a symbolic link in the way, even a dangling one, is never replaced', { skip: !POSIX }, () => {
  const root = project({ 'd.rst': DOC, 'e.rst': DOC }, { before: (r) => fs.symlinkSync('nowhere', path.join(r, 'd.md')) });
  const { plan } = planAndApply(root);
  assert.match(plan.out, /left +d\.rst .*d\.md already exists/);
  assert.ok(fs.lstatSync(path.join(root, 'd.md')).isSymbolicLink() && exists(root, 'd.rst'));
});

test('a new name that git ignores is not written, so no document can drop out of the next commit', () => {
  const root = project({ '.gitignore': 'ign.md\n', 'ign.rst': DOC });
  const { plan, apply } = planAndApply(root);
  assert.match(plan.out, /left +ign\.rst .*git ignores ign\.md/);
  assert.equal(apply.code, 1);
  assert.ok(exists(root, 'ign.rst') && !exists(root, 'ign.md'));
});

test('a plan file that is a symbolic link is refused, and its target keeps its bytes', { skip: !POSIX }, () => {
  const root = project({ 'a.rst': DOC });
  const victim = path.join(tmp(), 'victim');
  fs.writeFileSync(victim, 'keep me\n');
  fs.symlinkSync(victim, path.join(root, '.emberdoor', 'inventory', 'doc-plan.json'));
  const r = normalise(root, 'plan');
  assert.equal(r.code, 2, r.all);
  assert.equal(fs.readFileSync(victim, 'utf8'), 'keep me\n');
  assert.equal(normalise(root, 'apply').code, 2);
});

test('a folder that cannot be written stops the run before anything is written', { skip: !POSIX || process.getuid?.() === 0 }, () => {
  const root = project({ 'a.rst': DOC, 'ro/b.rst': DOC });
  normalise(root, 'plan');
  fs.chmodSync(path.join(root, 'ro'), 0o500);
  const r = normalise(root, 'apply');
  fs.chmodSync(path.join(root, 'ro'), 0o700);
  assert.equal(r.code, 2, r.all);
  assert.match(r.err, /ro\/b\.rst: .*cannot be written[^]*Nothing was written/);
  assert.equal(git(root, 'status', '--porcelain'), '');
});

test('a write that fails half way says what changed and how to go back', async () => {
  const { apply } = await import('../skills/docs-site/scripts/doc-normalise.mjs');
  const root = project({ 'a.rst': DOC, 'b.rst': DOC });
  normalise(root, 'plan');
  let calls = 0;
  const rename = (from, to) => { calls += 1; if (calls > 1) throw Object.assign(new Error('x'), { code: 'EIO' }); fs.renameSync(from, to); };
  const r = apply(root, { rename });
  assert.equal(r.code, 1);
  const said = r.lines.join('\n');
  assert.match(said, /stopped half way \(EIO\)/);
  assert.match(said, /new files to delete: a\.md/);
  assert.match(said, /git restore -- a\.rst/);
  assert.deepEqual(fs.readdirSync(root).filter((f) => f.endsWith('.tmp')), []);
});

test('a committed document with a secret is left and does not block the others, and no line of it is printed', () => {
  const secret = `ghp_${'a1B2c3D4'.repeat(5).slice(0, 36)}`;
  const root = project({ 'a.rst': `A\n=\n\ntoken ${secret}\n`, 'b.rst': DOC });
  const { plan, apply } = planAndApply(root);
  assert.ok(!(plan.all + apply.all).includes(secret));
  assert.match(plan.out, /left +a\.rst .*looks like a secret/);
  assert.equal(apply.code, 1, apply.all);
  assert.ok(exists(root, 'b.md') && exists(root, 'a.rst'));
  write(root, 'c.rst', DOC);
  inventory(root);
  normalise(root, 'plan');
  assert.match(normalise(root, 'apply').err, /c\.rst is uncommitted or untracked/);
  assert.equal(read(root, 'c.rst'), DOC);
});
