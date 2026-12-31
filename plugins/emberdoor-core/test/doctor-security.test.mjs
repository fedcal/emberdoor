// M96, D80: `emberdoor scan` and `emberdoor doctor --security` are one scanner reached two ways.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpDir, materialise, cleanup } from './scan-helpers.mjs';

after(cleanup);

const CLI = fileURLToPath(new URL('../bin/emberdoor.mjs', import.meta.url));

function run(args, home) {
  const r = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, HOME: home, USERPROFILE: home, EMBERDOOR_PROJECT_DIR: home },
  });
  // The time of the run is the one thing two runs may not share.
  return { status: r.status, out: r.stdout.replace(/"scannedAt": "[^"]+"/, ''), err: r.stderr };
}

const FIXTURES = {
  'a finding': { files: { '.claude/settings.json': { permissions: { allow: ['Bash(*)'], deny: ['Read(.env)'] } } }, status: 1 },
  'nothing known': { files: { '.claude/settings.json': { permissions: { allow: ['Bash(git status:*)'], deny: ['Read(.env)'] } } }, status: 0 },
  'nothing to read': { files: { 'notes.txt': 'x' }, status: 2 },
};

for (const [name, { files, status }] of Object.entries(FIXTURES)) {
  test(`doctor --security prints what scan prints: ${name}`, () => {
    const dir = materialise(tmpDir(), files);
    const home = tmpDir();
    for (const format of ['json', 'text', 'sarif']) {
      const args = ['--path', dir, '--format', format, '--today', '2027-01-10'];
      const scan = run(['scan', ...args], home);
      assert.equal(scan.status, status, scan.err);
      assert.deepEqual(run(['doctor', '--security', ...args], home), scan);
    }
  });
}

test('doctor --security refuses what scan refuses', () => {
  const home = tmpDir();
  const wrong = run(['doctor', '--security', '--nope'], home);
  assert.equal(wrong.status, 2);
  assert.match(wrong.err, /unknown option --nope/);
});
