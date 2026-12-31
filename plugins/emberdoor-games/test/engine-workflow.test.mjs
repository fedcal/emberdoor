/** The download step of .github/workflows/godot-engine.yml, run as it stands there with a `curl` of our own (Q214). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const TEXT = fs.readFileSync(fileURLToPath(new URL('../../../.github/workflows/godot-engine.yml', import.meta.url)), 'utf8').replaceAll('\r\n', '\n');
const step = /- name: Download one release and check it before opening it\n[\s\S]*?run: \|\n((?: {10}.*\n)+)/.exec(TEXT)[1].replace(/^ {10}/gm, '');
/** SHA-512 of an empty file. */
const EMPTY = 'cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e';
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function download(curl, text = step) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'godot-step-'));
  made.push(dir);
  fs.mkdirSync(path.join(dir, 'bin'));
  fs.writeFileSync(path.join(dir, 'bin', 'curl'), `#!/bin/bash\n${curl}\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, 'bin', 'unzip'), '#!/bin/bash\ntouch unpacked\n', { mode: 0o755 });
  const env = { ...process.env, PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}`, RELEASE: '4.8-stable', RUNNER_OS: 'Linux', GITHUB_ENV: path.join(dir, 'env') };
  const r = spawnSync('bash', ['-c', text], { cwd: dir, env, encoding: 'utf8', timeout: 30_000 });
  return { code: r.status, said: r.stdout + r.stderr, unpacked: fs.existsSync(path.join(dir, 'unpacked')) };
}

test('a download that fails ends with 2, other bytes with 1, and neither is unpacked', { skip: process.platform === 'win32' }, () => {
  const failed = download('exit 22');
  assert.deepEqual([failed.code, failed.unpacked], [2, false], failed.said);
  const other = download('echo other > godot/Godot_v4.8-stable_linux.x86_64.zip');
  assert.deepEqual([other.code, other.unpacked], [1, false], other.said);
  const good = download(': > godot/Godot_v4.8-stable_linux.x86_64.zip', step.replace(/sha512=[0-9a-f]{128}/, `sha512=${EMPTY}`));
  assert.deepEqual([good.code, good.unpacked], [0, true], good.said);
});

test('the job has one version, its SHA-512, few permissions, a limit of time and no cache', () => {
  const release = JSON.parse(fs.readFileSync(new URL('./engine/recorded.json', import.meta.url), 'utf8')).about.engine.version.split('.').slice(0, 3).join('.').replace('.stable', '-stable');
  assert.match(TEXT, new RegExp(`^ {2}RELEASE: ${release}$`, 'm'), 'the version that was recorded');
  const [digests, files] = [TEXT.match(/sha512=[0-9a-f]{128}$/gm), TEXT.match(/file=\S+/g)];
  assert.deepEqual([new Set(digests).size, files.length], [3, 3]);
  assert.ok(files.every((f) => f.includes(`_v${release}_`)), 'archives of that release');
  assert.match(TEXT, /^permissions:\n {2}contents: read\n/m);
  assert.equal(TEXT.match(/permissions:/g).length, 1);
  assert.equal(TEXT.match(/timeout-minutes:/g).length, TEXT.match(/runs-on:/g).length);
  assert.doesNotMatch(TEXT, /actions\/cache|\bcache:|continue-on-error|secrets\./);
});
