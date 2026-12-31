/** The guide for a trial on free plans: what it tells a person to write works here, and both languages say the same. No real platform is asked. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { run } from '../lib/cli.mjs';
import { readYaml } from '../lib/yaml.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { MARKER_TOKEN, PLUGIN, cleanTemps, project } from './fixtures/project.mjs';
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
