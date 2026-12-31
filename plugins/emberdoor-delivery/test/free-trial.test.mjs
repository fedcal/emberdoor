/** The guide for a trial on free plans: what it tells a person to write works here, and both languages say the same. No real platform is asked. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { after, test } from 'node:test';

import { run } from '../lib/cli.mjs';
import { readYaml } from '../lib/yaml.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { MARKER_TOKEN, PLUGIN, STATE_DIR, cleanEnv, cleanTemps, project } from './fixtures/project.mjs';
import { recordingServer } from './fixtures/server.mjs';

after(cleanTemps);
const [en, it] = ['en', 'it'].map((l) => fs.readFileSync(path.join(PLUGIN, '..', '..', 'site', 'src', 'content', 'docs', l, 'how-to', 'try-the-delivery-cycle-for-free.md'), 'utf8'));
const blocks = (page, kind) => [...page.matchAll(new RegExp(`\`\`\`${kind}[^\\n]*\\n([\\s\\S]*?)\`\`\``, 'g'))].map((m) => m[1]);
const file = JSON.parse(blocks(en, 'json')[0]);

test('both languages give the same files, commands, sources and number of steps', () => {
  for (const kind of ['json', 'yaml', 'bash', 'text']) assert.deepEqual(blocks(it, kind), blocks(en, kind), kind);
  const links = (page) => [...page.matchAll(/\]\((https:[^)]+)\)/g)].map((m) => m[1]).sort();
  assert.deepEqual(links(it), links(en));
  assert.equal(it.match(/^\d\. /gm).length, en.match(/^\d\. /gm).length);
});

/** Where Claude Code keeps its copy of the marketplace, which has the folders of this repository. */
const COPY = '~/.claude/plugins/marketplaces/emberdoor/';
test('every command of the guide is one that the installation page has too, and the one for the terminal starts from a copy of the marketplace', () => {
  for (const [page, l] of [[en, 'en'], [it, 'it']]) {
    const install = fs.readFileSync(path.join(PLUGIN, '..', '..', 'site', 'src', 'content', 'docs', l, 'start', 'installation.mdx'), 'utf8');
    const typed = blocks(page, 'text')[0].trim().split('\n');
    assert.equal(typed.length, 5);
    for (const line of typed) assert.ok(install.includes(line.replace('enable emberdoor-delivery@', 'enable emberdoor-dev@')), `${l}: ${line}`);
    const [form] = install.match(/node ~\/\.claude\/plugins\/marketplaces\/\S+\.mjs/);
    const last = blocks(page, 'bash')[0].trim().split('\n').at(-1);
    assert.ok(last.startsWith(`${form} delivery `), last);
    assert.doesNotMatch(blocks(page, 'bash').join('\n'), /^emberdoor /m, 'there is no program with the bare name after an installation');
  }
  const [node, script, ...args] = blocks(en, 'bash')[0].trim().split('\n').at(-1).split(' ');
  assert.equal(node, 'node');
  const root = project(file, { files: false, on: false });
  assert.ok(fs.existsSync(path.join(root, STATE_DIR)));
  const r = spawnSync(process.execPath, [path.join(PLUGIN, '..', '..', script.slice(COPY.length)), ...args.filter((a) => a !== '--online')], { cwd: root, env: cleanEnv(), encoding: 'utf8', timeout: 60_000 });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /approval:production/);
});

test('it says that Claude Code needs an account of its own, and names no price', () => {
  for (const page of [en, it]) {
    assert.ok(page.includes('https://code.claude.com/docs/en/setup#authenticate'));
    assert.doesNotMatch(page, /[$€]\s?\d|\d\s?(?:[$€]|USD|EUR|euro)/i);
  }
});

test('with the settings of the guide the check says what the guide says it will', async () => {
  const REPO = `/repos/${file.forge.repository}`;
  const server = await recordingServer({
    [`GET ${REPO}`]: { json: { full_name: file.forge.repository, private: false } },
    [`GET ${REPO}/branches/main`]: { json: { name: 'main', protected: false } },
    [`GET ${REPO}/environments/production`]: { json: { name: 'production', can_admins_bypass: true, deployment_branch_policy: { protected_branches: false, custom_branch_policies: true }, protection_rules: [{ type: 'required_reviewers', prevent_self_review: false, reviewers: [{ type: 'User', reviewer: { id: 7 } }] }] } },
    [`GET ${REPO}/environments/production/deployment-branch-policies?per_page=100`]: { json: { total_count: 1, branch_policies: [{ name: 'v*', type: 'tag' }] } },
  });
  const out = [];
  const status = await run(['check', '--online'], { root: project(file, { files: false, on: false }), kernel, env: { FORGE_READ_TOKEN: MARKER_TOKEN }, out: (s) => out.push(s), errOut: (s) => out.push(s), http: { client: { baseUrl: server.url } } });
  await server.close();
  const text = out.join('\n');
  assert.equal(status, 1, text);
  assert.match(text, /enforced\s+approval:production/);
  assert.match(text, /tags that may deploy to "production": v\*/);
  assert.match(text, /\b7\b/, 'the account number');
});

test('the workflow deploys nothing, has no right, and waits at the environment of the guide', () => {
  const w = readYaml(blocks(en, 'yaml')[0]);
  assert.deepEqual([Object.keys(w.jobs), w.jobs.production.environment, w.jobs.production.steps.length], [['production'], file.environments[0].forgeEnvironment, 1]);
  assert.match(w.jobs.production.steps[0].run, /^echo /);
});
