/** The guide that puts a trial page online: its files and commands work here, and both languages say the same. No real platform is asked. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { run } from '../lib/cli.mjs';
import { readYaml } from '../lib/yaml.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { CONFIG_FILE, MARKER_TOKEN, PLUGIN, cleanTemps, project } from './fixtures/project.mjs';
import { recordingServer } from './fixtures/server.mjs';

const REPOSITORY = path.join(PLUGIN, '..', '..');
const pageOf = (l, name) => fs.readFileSync(path.join(REPOSITORY, 'site', 'src', 'content', 'docs', l, 'how-to', `${name}.md`), 'utf8');
const [en, it] = ['en', 'it'].map((l) => pageOf(l, 'put-a-trial-page-online-for-free'));
const blocks = (page, kind) => [...page.matchAll(new RegExp(`\`\`\`${kind}[^\\n]*\\n([\\s\\S]*?)\`\`\``, 'g'))].map((m) => m[1]);
/** The delivery file of the first guide, which this one goes on with. */
const file = JSON.parse(blocks(pageOf('en', 'try-the-delivery-cycle-for-free'), 'json')[0]);
const servers = [];
after(async () => { for (const s of servers) await s.close(); cleanTemps(); });

test('both languages give the same files, commands, sources, steps and tables', () => {
  for (const kind of ['html', 'yaml', 'json', 'bash']) {
    assert.ok(blocks(en, kind).length, kind);
    assert.deepEqual(blocks(it, kind), blocks(en, kind), kind);
  }
  const count = (page, what) => page.match(what).length;
  const links = (page) => [...page.matchAll(/\]\((https:[^)]+)\)/g)].map((m) => m[1]).sort();
  assert.deepEqual(links(it), links(en));
  for (const what of [/^\d\. /gm, /^\|/gm, /^## /gm]) assert.equal(count(it, what), count(en, what), String(what));
});

test('the first thing it says is how not to be charged by Atlassian, with the source and the day', () => {
  for (const [page, words] of [[en, /new.*no payment method/s], [it, /nuovo.*alcun metodo di pagamento/s]]) {
    const first = page.split(/^:::$/m)[0].split('---\n').at(-1);
    assert.match(first, /^\s*:::caution/);
    assert.match(first, words);
    assert.ok(first.includes('https://www.atlassian.com/licensing/usage-based-pricing') && first.includes('2026-12-31'));
    assert.doesNotMatch(page, /[$€]\s?\d|\d\s?(?:[$€]|USD|EUR|euro)/i, 'no price: it would go out of date');
  }
});

test('it says that the apps of Slack and Jira can write, names no other credential, and marks what nobody tried', () => {
  for (const [page, writes, tried, undo] of [[en, /can write the code/g, /\*\*Not tried:\*\*/g, 'Undo everything'], [it, /può scrivere il codice/g, /\*\*Non provato:\*\*/g, 'Annullare tutto']]) {
    assert.equal(page.match(writes).length, 2);
    assert.equal(page.match(tried).length, 2);
    assert.doesNotMatch(page, /`gh`|^gh /m, 'its sign-in reaches further than the token, and stays on the machine');
    const last = page.split(`## ${undo}\n`)[1];
    for (const place of ['Installed GitHub Apps', 'Authorized GitHub Apps', 'Authorized OAuth Apps']) assert.ok(last.includes(place), place);
  }
});

test('the workflow gives each job only its right, waits at the environment of the delivery file, and uses the actions of this repository', () => {
  const text = blocks(en, 'yaml')[0];
  const { permissions, jobs } = readYaml(text);
  assert.deepEqual(Object.keys(permissions ?? {}), []);
  assert.deepEqual(Object.keys(jobs), ['build', 'production']);
  assert.deepEqual(jobs.build.permissions, { contents: 'read' });
  assert.equal(jobs.build.environment, undefined);
  assert.deepEqual(jobs.production.permissions, { pages: 'write', 'id-token': 'write' });
  assert.equal(jobs.production.needs, 'build');
  assert.equal(jobs.production.environment.name, file.environments[0].forgeEnvironment);
  assert.doesNotMatch(text, /secrets\./);
  const ours = fs.readFileSync(path.join(REPOSITORY, '.github', 'workflows', 'docs.yml'), 'utf8');
  const uses = [...text.matchAll(/uses: (.+)$/gm)].map((m) => m[1]);
  assert.equal(uses.length, 3);
  for (const u of uses) assert.match(u, /^actions\/[\w-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
  for (const u of uses) assert.ok(ours.includes(u), `${u}: this repository uses another version`);
  assert.ok(blocks(en, 'html')[0].includes('Version 1'));
});

const R = `/repos/${file.forge.repository}`;
const sha = (c) => c.repeat(40);
const release = (id, tag, at) => ({ id, tag_name: tag, name: tag, draft: false, prerelease: false, published_at: at, created_at: at, html_url: `https://github.com/YOUR-NAME/delivery-trial/releases/tag/${tag}` });
const deployment = (id, commit, at) => ({ id, sha: commit, ref: 'x', environment: 'production', created_at: at, updated_at: at });
const succeeded = (at) => [{ id: 1, state: 'success', created_at: at }];
const production = { name: 'production', can_admins_bypass: true, deployment_branch_policy: { protected_branches: false, custom_branch_policies: true }, protection_rules: [{ type: 'required_reviewers', prevent_self_review: false, reviewers: [{ type: 'User', reviewer: { id: 7 } }] }] };
/** GitHub after the guide: v1.0.0 and v1.1.0 were deployed, and then v1.0.0 again. */
const GITHUB = {
  [R]: { full_name: file.forge.repository, private: false, default_branch: 'main' },
  [`${R}/branches/main`]: { name: 'main', protected: false },
  [`${R}/environments`]: { total_count: 1, environments: [production] },
  [`${R}/environments/production`]: production,
  [`${R}/environments/production/deployment-branch-policies`]: { total_count: 1, branch_policies: [{ name: 'v*', type: 'tag' }] },
  [`${R}/issues`]: [], [`${R}/pulls`]: [], [`${R}/labels`]: [],
  [`${R}/releases`]: [release(2, 'v1.1.0', '2027-01-02T10:00:00Z'), release(1, 'v1.0.0', '2027-01-01T10:00:00Z')],
  [`${R}/git/ref/tags/v1.0.0`]: { ref: 'refs/tags/v1.0.0', object: { type: 'commit', sha: sha('a') } },
  [`${R}/git/ref/tags/v1.1.0`]: { ref: 'refs/tags/v1.1.0', object: { type: 'commit', sha: sha('b') } },
  [`${R}/git/commits/${sha('a')}`]: { sha: sha('a'), tree: { sha: sha('c') }, committer: { date: '2027-01-01T09:00:00Z' } },
  [`${R}/git/commits/${sha('b')}`]: { sha: sha('b'), tree: { sha: sha('d') }, committer: { date: '2027-01-02T09:00:00Z' } },
  [`${R}/compare/v1.0.0...v1.1.0`]: { status: 'ahead', total_commits: 1, commits: [{ sha: sha('b') }] },
  [`${R}/deployments`]: [deployment(3, sha('a'), '2027-01-02T11:00:00Z'), deployment(2, sha('b'), '2027-01-02T10:05:00Z'), deployment(1, sha('a'), '2027-01-01T10:05:00Z')],
  [`${R}/deployments/1/statuses`]: succeeded('2027-01-01T10:06:00Z'),
  [`${R}/deployments/2/statuses`]: succeeded('2027-01-02T10:06:00Z'),
  [`${R}/deployments/3/statuses`]: succeeded('2027-01-02T11:01:00Z'),
};

/** The commands of the guide that start Emberdoor, as its arguments. */
const typed = blocks(en, 'bash').map((b) => b.trim()).filter((b) => b.startsWith('node ')).map((b) => b.split(' delivery ')[1].split(' '));
async function answer(args, settings) {
  const server = await recordingServer((key) => { const at = key.split(' ')[1].split('?')[0]; return at in GITHUB ? { json: GITHUB[at] } : undefined; });
  servers.push(server);
  const root = project(file, { files: false, on: false });
  if (settings) fs.writeFileSync(path.join(root, ...CONFIG_FILE.split('/')), settings);
  const out = [];
  const status = await run(args, { root, kernel, env: { FORGE_READ_TOKEN: MARKER_TOKEN }, out: (s) => out.push(s), errOut: (s) => out.push(s), http: { client: { baseUrl: server.url } } });
  assert.deepEqual(server.calls.filter((c) => c.method !== 'GET'), [], 'it only reads');
  return { status, text: out.join('\n') };
}

test('the commands are the ones of the first guide, and read says what the guide says after going back', async () => {
  const start = blocks(pageOf('en', 'try-the-delivery-cycle-for-free'), 'bash')[0].trim().split('\n').at(-1).split(' delivery ')[0];
  for (const b of blocks(en, 'bash').filter((x) => x.startsWith('node '))) assert.ok(b.startsWith(`${start} delivery `), b);
  assert.deepEqual(typed, [['read'], ['setup', '--plan']]);
  const r = await answer(typed[0]);
  assert.equal(r.status, 0, r.text);
  assert.match(r.text, /production .*last deployment succeeded 2027-01-02T11:01:00Z.*release v1\.0\.0/);
  assert.match(r.text, /What runs there now is not known/);
});

test('every command but check and read is off until the file of the guide turns it on, and then makes nothing', async () => {
  const off = await answer(typed[1]);
  assert.equal(off.status, 2);
  assert.match(off.text, /the delivery cycle is off/);
  const on = blocks(en, 'json')[0];
  const plan = await answer(typed[1], on);
  assert.equal(plan.status, 1, plan.text);
  assert.match(plan.text, /Nothing was written/);
  const apply = await answer(['setup', '--apply', '--yes'], on);
  assert.equal(apply.status, 2, apply.text);
  assert.match(apply.text, /creates nothing on GitHub/);
});
