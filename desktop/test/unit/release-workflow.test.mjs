/** What the release workflows may and may not do, read from their text: no YAML library is installed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PACKAGES } from '../../scripts/release/manifest.mjs';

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
  assert.match(jobs(release).guard, /required_reviewers/);
  assert.match(release, /tags: \['desktop-v\*'\]/);
});

test('the plugins release workflow does not start on a tag of the app', () => {
  assert.match(read('release.yml'), /tags: \['v\*\.\*\.\*'\]/);
});

test('the workflow keeps the names that the manifest offers', () => {
  for (const [, nameOf] of PACKAGES) {
    const [before, after] = nameOf('#').split('#');
    const written = before.startsWith('foundry-desktop_') ? release.includes('out/*.deb') : release.includes(`${before}$VERSION${after}`);
    assert.ok(written, nameOf('#'));
  }
});

test('a dry run needs no real data files, and a release refuses the examples', () => {
  const build = jobs(release).build;
  assert.match(build, /if \[ "\$RELEASE" = true \]; then\n +npm run package -- --distribute\n +else\n +npm run package\n/);
});

test('with no update key pinned the release goes out without a manifest, and says so', () => {
  const draft = jobs(release).draft;
  assert.match(draft, /require\('\.\/src\/data\/update\.json'\)\.keys\.length/);
  assert.match(draft, /if \[ "\$keys" -gt 0 \]; then\n +node scripts\/release\/manifest\.mjs new[^\n]*\n +node scripts\/release\/sign\.mjs/);
  assert.match(draft, /does not tell you about newer versions/);
});
