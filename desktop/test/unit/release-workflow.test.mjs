/** What the release workflows may and may not do, read from their text: no YAML library is installed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PACKAGES } from '../../src/core/update/packages.mjs';

const read = (name) => readFileSync(new URL(`../../../.github/workflows/${name}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const release = read('desktop-release.yml');
const WORKFLOWS = [release, read('desktop-manifest.yml')];
/** The text of each job, by its name in the file. */
const jobs = (text) => Object.fromEntries(text.split('\njobs:\n')[1].split(/\n(?= {2}[\w-]+:\n)/).map((block) => [/^ *([\w-]+):/.exec(block)[1], block]));

test('every action is pinned by a full commit, with its version beside it', () => {
  for (const text of WORKFLOWS) {
    const used = [...text.matchAll(/uses: (.+)/g)].map((m) => m[1]);
    assert.ok(used.length > 2);
    for (const line of used) assert.match(line, /^[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
  }
});

test('nothing from a pull request starts them, and they read only unless a job says otherwise', () => {
  for (const text of WORKFLOWS) {
    assert.doesNotMatch(text, /pull_request|workflow_run|issue_comment|secrets: inherit/);
    assert.match(text, /^permissions:\n {2}contents: read\n/m);
  }
  const writing = Object.entries(jobs(release)).filter(([, job]) => /: write\b/.test(job)).map(([name]) => name);
  assert.deepEqual(writing, ['draft']);
});

test('secrets are named only in jobs that a person approves, and nowhere else', () => {
  for (const text of WORKFLOWS) for (const [name, job] of Object.entries(jobs(text))) {
    if (/secrets\./.test(job)) assert.match(job, /\n {4}environment: desktop-release\n/, name);
    assert.doesNotMatch(job, /echo[^\n]*secrets\./, name);
  }
  assert.doesNotMatch(release.split('\njobs:\n')[0], /secrets\./);
});

test('no value from outside is pasted into a command: it arrives in the environment', () => {
  for (const text of WORKFLOWS) {
    const commands = [...text.matchAll(/\n( +)(?:- )?run: (\|\n(?:\1 {2,}.*\n|\n)+|.+)/g)].map((m) => m[2]);
    assert.ok(commands.length > 0);
    for (const command of commands) assert.doesNotMatch(command, /\$\{\{/);
  }
});

test('the release is a draft, is never the latest one, and needs the approval to exist first', () => {
  assert.match(release, /flags=\(--draft --verify-tag --latest=false\)/);
  assert.doesNotMatch(release, /--draft=false|make_latest|gh release edit/);
  assert.match(jobs(release).guard, /guard\.mjs/);
  assert.match(release, /tags: \['desktop-v\*'\]/);
});

test('the plugins release workflow does not start on a tag of the app', () => {
  assert.match(read('release.yml'), /tags: \['v\*\.\*\.\*'\]/);
});

test('the workflow takes the app’s name from one place, and keeps the names that the manifest offers', () => {
  assert.doesNotMatch(release.replace(/^\s*#.*$/gm, ''), /Emberdoor|emberdoor|Emberdoor Desktop|emberdoor-desktop/);
  assert.ok(release.includes('out/$APP_FILE-$VERSION-mac-arm64.zip') && release.includes('out/*.deb'));
  assert.equal(PACKAGES.length, 2);
});

test('a dry run needs no real data files, and a release refuses the examples', () => {
  const build = jobs(release).build;
  assert.match(build, /if \[ "\$RELEASE" = true \]; then\n +npm run package -- --distribute\n +else\n +npm run package\n/);
});

test('a system that is not delivered cannot hold a release back, and Linux is tried by the script that was tried before', () => {
  const { build, linux } = jobs(release);
  assert.match(build, /\["ubuntu-latest"\{0\}\{1\}\]', vars\.DESKTOP_RELEASE_MACOS == 'true' && ',"macos-latest"' \|\| '', vars\.MSIX_IDENTITY_NAME != ''/);
  assert.match(build, /if: runner\.os == 'Linux'\n +run: scripts\/linux\/check\.sh\n/);
  assert.doesNotMatch(build.replaceAll('UNSEEN_DISPLAY=1 xvfb-run', ''), /xvfb-run/, 'a hidden window on Linux is seconds late');
  assert.match(linux, /install -y \.\/out\/\*_amd64\*\.deb/);
  assert.match(linux, /path: desktop\/out\/\*_amd64\*\.deb\n/);
});

test('a dry run goes through the guard and the draft job, and neither signs nor publishes there', () => {
  const { guard, draft } = jobs(release);
  assert.match(guard, /node desktop\/scripts\/release\/guard\.mjs > said\.txt\n/);
  assert.match(draft, /needs\.guard\.outputs\.approval == 'true'/);
  assert.doesNotMatch(draft.split('\n    if:')[1].split('\n')[0], /release == 'true' &&/);
  assert.match(draft, /if: needs\.guard\.outputs\.release == 'true' && steps\.assemble/);
  assert.match(draft, /if \[ "\$RELEASE" != true \]; then\n.*\n +ls desktop\/release\n +exit 0\n/);
  assert.equal(draft.match(/secrets\./g).length, 1);
});

test('the manifest is changed only from main, after the same guard, and before the key is anywhere near', () => {
  const { guard, sign } = jobs(WORKFLOWS[1]);
  assert.match(guard, /\n {4}if: github\.ref == 'refs\/heads\/main'\n/);
  assert.match(guard, /run: node desktop\/scripts\/release\/guard\.mjs environment\n/);
  assert.doesNotMatch(guard, /secrets\.|environment: /);
  assert.match(sign, /\n {4}needs: guard\n/);
  assert.match(jobs(release).build, /macOS\) node scripts\/release\/mark\.mjs direct "\$AUTO_INSTALL" ;;\n +\*\) node scripts\/release\/mark\.mjs direct ;;/);
});

test('a dry run attests nothing: an unsigned file never gets this repository’s provenance', () => {
  const uses = [...release.matchAll(/uses: actions\/attest[\w-]*@.*\n(.*)\n/g)].map((m) => m[1].trim());
  assert.deepEqual(uses, ["if: needs.guard.outputs.release == 'true'"]);
});

test('into a release go only a macOS archive that was signed and the Linux package: no Windows file, and nothing unsigned', () => {
  const uploads = [...release.matchAll(/uses: actions\/upload-artifact@.*\n +with:\n +name: (.+)\n/g)].map((m) => m[1]);
  assert.deepEqual(uploads, ['built-${{ runner.os }}', 'release-macos', "${{ needs.guard.outputs.release == 'true' && 'release-linux' || 'UNSIGNED-linux' }}", 'store-windows']);
  const { draft, ...others } = jobs(release);
  assert.match(draft, /pattern: \$\{\{ needs\.guard\.outputs\.release == 'true' && 'release-\*' \|\| 'UNSIGNED-\*' \}\}/);
  // The macOS archive is uploaded under a release name by the signing job alone, after it was signed and asked about.
  const signing = others['sign-macos'];
  assert.ok(signing.indexOf('sign-mac.mjs') < signing.indexOf('spctl --assess') && signing.indexOf('spctl --assess') < signing.indexOf('name: release-macos'));
  assert.doesNotMatch(others.build + others['windows-store'], /name: release-/);
  assert.match(draft, /sha256sum -- \* > \.\.\/SHA256SUMS/);
  assert.match(draft, /\[ "\$CHANNEL" = beta \] && flags\+=\(--prerelease\)/);
  assert.match(draft, /subject-path: desktop\/release\/\*/);
});

test('every workflow of the app runs only pinned actions', () => {
  const all = readdirSync(new URL('../../../.github/workflows/', import.meta.url)).filter((name) => /^desktop.*\.yml$/.test(name));
  assert.ok(all.includes('desktop-store-trial.yml'));
  for (const name of all) for (const [, line] of read(name).matchAll(/uses: (.+)/g)) {
    assert.match(line, /^[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, name);
  }
});

test('the trial of the Store package can only read, and gets no secret', () => {
  const trial = read('desktop-store-trial.yml');
  assert.match(trial, /^permissions:\n {2}contents: read\n/m);
  assert.doesNotMatch(trial, /:\s*write(-all)?\b|secrets[.:]|pull_request/);
});

// A copy marked "direct" would look for updates of its own, which the Store does not allow.
test('a build for Windows is marked as delivered by the store', () => {
  assert.match(release, /\n\s+Windows\) node scripts\/release\/mark\.mjs store ;;\n/);
  assert.deepEqual([...read('desktop-store-trial.yml').matchAll(/mark\.mjs (.+)/g)].map((m) => m[1]), ['store']);
});
