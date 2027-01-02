/**
 * Every plugin holds its own copy of lib/safe-git.mjs, and the copy is what runs there. scripts/sync-shared.mjs keeps the
 * text equal; here each one is run, beside the programs it is started with, and held to the same answers.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';

const PLUGINS = fileURLToPath(new URL('../../', import.meta.url));
const COPIES = fs.readdirSync(PLUGINS).map((name) => path.join(PLUGINS, name, 'lib', 'safe-git.mjs')).filter((file) => fs.existsSync(file));

const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 }); });
const plain = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));

/** One commit, and a filter that the project itself names. */
function repository() {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-safe-git-copy-')));
  made.push(dir);
  const git = (...args) => {
    const r = spawnSync('git', args, { cwd: dir, env: { ...plain, GIT_CONFIG_NOSYSTEM: '1', HOME: dir, USERPROFILE: dir }, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  };
  git('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'a.txt'), 'one\n');
  git('add', 'a.txt');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.org', 'commit', '-q', '-m', 'one');
  git('config', 'filter.theirs.clean', 'theirs');
  return dir;
}

test('there are copies to run', () => { assert.ok(COPIES.length > 5, String(COPIES.length)); });

for (const copy of COPIES) {
  test(`${path.relative(PLUGINS, copy)} answers as the source does`, async () => {
    const { askGit, runGit, runGitWhole } = await import(pathToFileURL(copy).href);
    const dir = repository();
    const text = ['cat-file', 'blob', 'HEAD:a.txt'];
    const asked = askGit(dir, text);
    assert.deepEqual([asked.ok, asked.status, asked.out.toString()], [true, 0, 'one\n']);
    assert.equal(askGit(dir, ['cat-file', '-e', 'HEAD:nothing']).ok, false);
    assert.equal(runGit(dir, text), 'one\n');
    const whole = runGitWhole(dir, ['hash-object', '--no-filters', '--stdin'], { input: 'one\n' });
    assert.deepEqual([whole.output.toString().trim().length, whole.warnings], [40, []]);
    assert.throws(() => runGitWhole(dir, ['cat-file', 'blob', 'HEAD:nothing']));
    for (const [name, start] of Object.entries({ askGit, runGit, runGitWhole })) {
      assert.throws(() => start(dir, ['status', '--porcelain']), (err) => /filter\.theirs\.clean/.test(err.message) && String(err.named) === 'filter.theirs.clean', `${name}: a command that can start the filter`);
      assert.throws(() => start(path.join(dir, 'no-such-folder'), ['status', '--porcelain']), `${name}: git cannot say what the settings name, so nothing is started`);
    }
  });
}
