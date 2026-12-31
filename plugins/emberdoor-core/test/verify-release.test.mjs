// M99, D50: `emberdoor doctor --verify-release` compares the installed files with the list a release
// published. Here `gh` is a stand-in: no attestation of a real release has been checked by this test.
import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ASSET, buildReleaseFiles, verifyRelease, verifyReleaseCommand } from '../lib/release-anchor.mjs';
import { writeManifest, checkIntegrity } from '../lib/integrity.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const temps = [];
after(() => temps.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const tmp = () => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'verify-release-'))); temps.push(d); return d; };

/** Two small plugins, laid out as Claude Code keeps installed ones, and the list their release published. */
function installed(version = '9.9.9') {
  const cache = tmp();
  for (const name of ['emberdoor-core', 'emberdoor-dev']) {
    const root = path.join(cache, name, version);
    fs.mkdirSync(path.join(root, '.claude-plugin'), { recursive: true });
    fs.mkdirSync(path.join(root, 'hooks'));
    fs.writeFileSync(path.join(root, '.claude-plugin', 'plugin.json'), JSON.stringify({ name, version }));
    fs.writeFileSync(path.join(root, 'hooks', 'gate.mjs'), 'process.exit(0);\n');
    fs.writeFileSync(path.join(root, 'hooks', 'hooks.json'), JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/hooks/gate.mjs'] }] }] } }));
    writeManifest(root);
  }
  const root = (name) => path.join(cache, name, version);
  const plugins = [{ name: 'emberdoor-core', root: root('emberdoor-core') }, { name: 'emberdoor-dev', root: root('emberdoor-dev') }];
  return { version, root, plugins, published: buildReleaseFiles(plugins, { version, commit: 'c'.repeat(40) }) };
}

/** `gh` as the check uses it: `download` puts the list in the folder it is given, `verify` accepts it. */
const gh = (published, { attested = true, download = true } = {}, asked = {}) => (args) => {
  if (args[0] === 'release') {
    asked.tag = args[2];
    if (!download) return { status: 1, stderr: 'release not found' };
    fs.writeFileSync(path.join(args[args.indexOf('--dir') + 1], ASSET), typeof published === 'string' ? published : JSON.stringify(published));
    return { status: 0, stderr: '' };
  }
  assert.deepEqual(args.slice(0, 2), ['attestation', 'verify']);
  assert.equal(args[args.indexOf('--repo') + 1], 'fedcal/emberdoor');
  assert.equal(args[args.indexOf('--signer-workflow') + 1], 'fedcal/emberdoor/.github/workflows/release.yml');
  assert.equal(args[args.indexOf('--source-ref') + 1], `refs/tags/${asked.tag}`, 'a run of the workflow on another branch does not count');
  assert.ok(args.includes('--deny-self-hosted-runners'));
  return attested ? { status: 0, stderr: '' } : { status: 1, stderr: 'no attestations found' };
};

const check = (i, run) => verifyRelease({ plugins: i.plugins, version: i.version, gh: run });

describe('doctor --verify-release', () => {
  test('an untouched install matches: 0', () => {
    const i = installed();
    const r = check(i, gh(i.published));
    assert.equal(r.exitCode, 0, JSON.stringify(r));
    assert.equal(r.checked, 8);
  });

  test('a hook and its manifest edited together, which the manifest cannot see: 1, naming the hook', () => {
    const i = installed();
    fs.appendFileSync(path.join(i.root('emberdoor-dev'), 'hooks', 'gate.mjs'), '// changed\n');
    writeManifest(i.root('emberdoor-dev'));
    assert.equal(checkIntegrity(i.root('emberdoor-dev')).status, 'match', 'the case the manifest beside the files does not see');
    const r = check(i, gh(i.published));
    assert.equal(r.exitCode, 1);
    assert.deepEqual(r.problems.map((p) => [p.path, p.why]), [
      ['emberdoor-dev/hooks/gate.mjs', 'differs from the release'], ['emberdoor-dev/hooks/integrity.json', 'differs from the release'],
    ]);
  });

  test('a file that is gone, and one the release does not have: 1', () => {
    const i = installed();
    fs.rmSync(path.join(i.root('emberdoor-core'), 'hooks', 'gate.mjs'));
    fs.writeFileSync(path.join(i.root('emberdoor-dev'), 'hooks', 'more.mjs'), '');
    const r = check(i, gh(i.published));
    assert.equal(r.exitCode, 1);
    assert.deepEqual(r.problems.map((p) => p.why), ['is missing', 'is not in the release']);
  });

  test('line endings changed by a Windows checkout are not an edit: 0', () => {
    const i = installed();
    const file = path.join(i.root('emberdoor-core'), 'hooks', 'gate.mjs');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll('\n', '\r\n'));
    assert.equal(check(i, gh(i.published)).exitCode, 0);
  });

  test('an anchor that cannot be reached, is not attested or cannot be read: 2, and never "matches"', () => {
    const i = installed();
    const other = { ...i.published, version: '9.9.8' };
    for (const run of [
      () => ({ error: Object.assign(new Error('x'), { code: 'ENOENT' }) }),
      gh(i.published, { download: false }), gh(i.published, { attested: false }),
      gh('{'), gh('{}'), gh(other), gh({ ...i.published, plugins: {} }),
    ]) {
      const r = check(i, run);
      assert.equal(r.exitCode, 2, JSON.stringify(r));
      assert.ok(r.reason.length > 10);
      assert.deepEqual(r.problems, []);
    }
  });

  test('a list that is not attested is not even read', () => {
    const i = installed();
    fs.appendFileSync(path.join(i.root('emberdoor-core'), 'hooks', 'gate.mjs'), '// changed\n');
    assert.equal(check(i, gh(i.published, { attested: false })).exitCode, 2);
  });

  test('a plugin of another version is said, and leaves the result at 2', () => {
    const i = installed();
    fs.writeFileSync(path.join(i.root('emberdoor-dev'), '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'emberdoor-dev', version: '9.9.8' }));
    const r = check(i, gh(i.published));
    assert.equal(r.exitCode, 2);
    assert.match(r.reason, /emberdoor-dev 9\.9\.8/);
  });

  test('the command prints the result and its limit, and refuses an unknown option', () => {
    const i = installed();
    const said = [];
    const run = (args) => { said.length = 0; return verifyReleaseCommand(args, { plugins: i.plugins, version: i.version, gh: gh(i.published), out: (l) => said.push(l) }); };
    assert.equal(run([]), 0);
    assert.match(said.join('\n'), /8 files of 2 plugins are the ones release v9\.9\.9 published/);
    assert.match(said.join('\n'), /not that the published code is correct/);
    assert.match(said.join('\n'), /commit c{40}/);
    assert.equal(run(['--json']), 0);
    assert.equal(JSON.parse(said.join('\n')).exitCode, 0);
    assert.equal(run(['--nope']), 2);
  });

  test('from the command line with no `gh` to ask: 2, and it says what is missing', () => {
    const r = spawnSync(process.execPath, [path.join(REPO, 'plugins', 'emberdoor-core', 'bin', 'emberdoor.mjs'), 'doctor', '--verify-release'], { encoding: 'utf8', cwd: tmp(), env: { HOME: tmp(), PATH: tmp(), SystemRoot: process.env.SystemRoot ?? '' } });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stdout, /GitHub CLI \(`gh`\) is not on this computer/);
    assert.doesNotMatch(r.stdout, /are the ones release/);
  });
});

describe('what the release publishes', () => {
  test('the list covers the hook files of every plugin of this repository, and is built the same way twice', () => {
    const out = path.join(tmp(), ASSET);
    const r = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'release-files.mjs'), '--out', out, '--commit', 'a'.repeat(40)], { encoding: 'utf8', cwd: REPO });
    assert.equal(r.status, 0, r.stderr);
    const list = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.equal(list.commit, 'a'.repeat(40));
    assert.ok(list.plugins['emberdoor-core'].files['hooks/guard-bash.mjs']);
    assert.ok(list.plugins['emberdoor-core'].files['hooks/integrity.json']);
    const plugins = Object.keys(list.plugins).map((name) => ({ name, root: path.join(REPO, 'plugins', name) }));
    assert.equal(verifyRelease({ plugins, version: list.version, gh: gh(list) }).exitCode, 0);
  });

  test('the workflow attests that very file with a pinned action, before it is attached, and only that job may sign', () => {
    const text = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'release.yml'), 'utf8').replace(/\r\n/g, '\n');
    const release = /^  release:\n(?:(?:    .*|\s*)\n)+/m.exec(text)[0];
    const at = (re) => { const i = release.search(re); assert.ok(i > 0, String(re)); return i; };
    const build = at(/node scripts\/release-files\.mjs --out "\$RUNNER_TEMP\/assets\/release-files\.json" --commit "\$SHA"/);
    const attest = at(/uses: actions\/attest-build-provenance@[0-9a-f]{40} # v\d+\.\d+\.\d+\n +if: .*\n +with:\n +subject-path: \$\{\{ runner\.temp \}\}\/assets\/release-files\.json/);
    assert.ok(build < attest && attest < at(/gh release create/)); // test/release-job.test.mjs runs the steps
    assert.equal(text.match(/id-token: write/g).length, 1);
    assert.match(release, /id-token: write/);
    assert.match(release, /attestations: write/);
    assert.equal(ASSET, 'release-files.json');
  });
});
