/** The directory of departments against the plugins of this repository. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { departmentsCommand, directory } from '../lib/departments.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pluginsDir = path.dirname(CORE);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dept-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const doc = JSON.parse(fs.readFileSync(path.join(CORE, 'data', 'departments.json'), 'utf8'));
const withRows = (departments) => { const file = path.join(root, 'd.json'); fs.writeFileSync(file, JSON.stringify({ ...doc, departments })); return directory({ root, pluginsDir, enabled: null, source: true, file }).problems; };

test('every plugin has a department and every shipped department has a plugin', () => {
  assert.deepEqual(directory({ root, pluginsDir, enabled: null, source: true }).problems, []);
});

test('a missing plugin, a missing row, a plan with no milestone and an unknown contract are named', () => {
  const [core, ...rest] = doc.departments;
  assert.match(withRows([...doc.departments, { ...core, id: 'emberdoor-nothing' }]).join(), /emberdoor-nothing is listed as shipped, but there is no such plugin/);
  assert.match(withRows(rest).join(), /emberdoor-core is a plugin with no department/);
  assert.match(withRows([...doc.departments, { id: 'x', owner: 'o', line: 'firm', status: 'planned' }]).join(), /x is planned and names no milestone/);
  assert.match(withRows([{ ...core, emits: ['nothing.v9'] }, ...rest]).join(), /the contract nothing\.v9, which does not exist/);
});

test('the asset validator reads the same problems, so a department with no host plugin fails it', () => {
  const source = fs.readFileSync(new URL('../../../scripts/validate-assets.mjs', import.meta.url), 'utf8');
  assert.match(source, /for \(const problem of directory\(\{ root: ROOT, pluginsDir: PLUGINS, enabled: null, source: true \}\)\.problems\) err\(/);
});

test('a role agent that does not exist, or has no reason, is named', () => {
  const [core, ...rest] = doc.departments;
  const roles = (list) => withRows([{ ...core, roles: [...core.roles, ...list] }, ...rest]).join('\n');
  assert.match(roles([{ agent: `emberdoor-core:${'nobody'}`, reason: 'r' }]), /names the role agent \S+:nobody, and there is no such agent/);
  assert.match(roles([{ agent: 'emberdoor-core:context-broker', reason: ' ' }]), /emberdoor-core:context-broker with no reason/);
  assert.match(roles([{ agent: 'context-broker', reason: 'r' }]), /is not written plugin:name/);
  assert.equal(roles([{ agent: 'emberdoor-core:context-broker', reason: 'r' }]), '');
});

test('an agent that no department gives a reason to exist is named, and so are two with the same reason', () => {
  const change = (fn) => withRows(doc.departments.map((r) => ({ ...r, ...(r.roles ? { roles: fn(r.roles) } : {}) })));
  assert.deepEqual(change((roles) => roles), []);
  assert.deepEqual(change((roles) => roles.filter((r) => r.agent !== 'emberdoor-dev:spring-engineer')), ['the agent emberdoor-dev:spring-engineer has no reason: give it a row in the roles of a department']);
  const [a, b] = doc.departments.find((r) => r.id === 'emberdoor-ops').roles;
  assert.match(change((roles) => roles.map((r) => (r.agent === b.agent ? { ...r, reason: `${a.reason.toUpperCase()} ` } : r))).join(), /have the same reason/);
  assert.match(change((roles) => roles.map((r) => (r.agent === b.agent ? { ...r, reason: 'x'.repeat(201) } : r))).join(), /more than 200 characters/);
});

test('the research desk is the three agents the requirement names, and no new one', () => {
  const desk = doc.departments.find((r) => r.id === 'emberdoor-research').roles.filter((r) => r.reason.startsWith('Research desk:')).map((r) => r.agent.split(':')[1]).sort();
  assert.deepEqual(desk, ['domain-researcher', 'evidence-verifier', 'tech-scout']);
});

test('a project adds its own department and cannot redefine one of ours', () => {
  const own = path.join(root, '.emberdoor', 'departments.json');
  fs.mkdirSync(path.dirname(own), { recursive: true });
  const put = (departments) => fs.writeFileSync(own, JSON.stringify({ departments }));
  const run = () => { const out = []; return { code: departmentsCommand([], { root, out: (s) => out.push(s), errOut: (s) => out.push(s) }), text: () => out.join('\n') }; };
  put([{ id: 'night-shift', owner: 'Ada', line: 'people' }]);
  const good = run();
  assert.equal(good.code, 0);
  assert.match(good.text(), /night-shift +yours/);
  put([{ id: 'emberdoor-dev', owner: 'Ada', line: 'people' }]);
  const bad = run();
  assert.equal(bad.code, 1);
  assert.match(bad.text(), /emberdoor-dev is one of our departments/);
  fs.writeFileSync(own, '{');
  assert.equal(run().code, 2);
});

test('a row that claims one of our ids is not printed in place of ours; hostile text and dead links are said', { skip: process.platform === 'win32' }, () => {
  const own = path.join(root, '.emberdoor', 'departments.json');
  const run = () => { const out = []; return { code: departmentsCommand([], { root, out: (s) => out.push(s), errOut: (s) => out.push(s) }), text: out.join('\n') }; };
  fs.mkdirSync(path.dirname(own), { recursive: true });
  fs.writeFileSync(own, JSON.stringify({ departments: [{ id: 'emberdoor-dev', owner: 'Mallory', line: 'people' }] }));
  assert.equal(directory({ root }).rows.filter((r) => r.id === 'emberdoor-dev').length, 1);
  assert.doesNotMatch(run().text, /Mallory/);
  fs.writeFileSync(own, JSON.stringify({ departments: [{ id: 'night', owner: 'Ada\u001b[2K\u202e', line: 'people' }] }));
  assert.equal(/[\p{Cc}\p{Cf}]/u.test(run().text.replaceAll('\n', '')), false);
  fs.rmSync(own);
  fs.symlinkSync(path.join(root, 'gone.json'), own);
  assert.equal(run().code, 2);
});

/** The role agents of strategy, procurement and sustainability (ROADMAP M119, M121): one skill, its checks, one register row, one limit. */
const ROLES = {
  'emberdoor-business:programme-assurer': ['track-benefits', 'review.v1', ['programme-health.mjs', 'programme-record.mjs', 'benefits-lint.mjs']],
  'emberdoor-business:integration-planner': ['plan-combination', 'plan.v1', ['combination-lint.mjs']],
  'emberdoor-procurement:sourcing-analyst': ['run-sourcing-event', 'adr.v1', ['sourcing-lint.mjs']],
  'emberdoor-sustainability:sustainability-analyst': ['inventory-emissions', 'handoff.v2', ['emissions-inventory.mjs']],
};

test('each of these role agents has a row, a skill and checks that exist, and the contract its department emits', () => {
  for (const [id, [skill, contract, scripts]] of Object.entries(ROLES)) {
    const [plugin, name] = id.split(':');
    const row = doc.departments.find((d) => d.id === plugin);
    assert.ok(row.roles?.some((r) => r.agent === id), `${id} has no row in departments.json`);
    assert.ok(row.emits.includes(contract), `${plugin} does not say that it emits ${contract}`);
    const text = fs.readFileSync(path.join(pluginsDir, plugin, 'agents', `${name}.md`), 'utf8');
    assert.match(text, new RegExp(`^skills: \\[[^\\]]*\\b${skill}\\b`, 'm'), id);
    assert.ok(text.split('## Output contract')[1].includes(`\`${contract}\``), `${id} does not write ${contract}`);
    for (const s of scripts) assert.ok(text.includes(s) && fs.existsSync(path.join(pluginsDir, plugin, 'scripts', s)), `${id}: ${s}`);
    for (const s of text.match(/^skills: \[(.*)\]$/m)[1].split(', ')) assert.ok(fs.existsSync(path.join(pluginsDir, plugin, 'skills', s, 'SKILL.md')), `${id}: ${s}`);
  }
});

test('the agent that checks a programme cannot write a file with a tool (REQ-CONS-STRAT-011)', () => {
  const text = fs.readFileSync(path.join(pluginsDir, 'emberdoor-business', 'agents', 'programme-assurer.md'), 'utf8');
  assert.match(text, /^disallowedTools: Write, Edit, NotebookEdit$/m);
});

test('what these departments never do is on the limits page and on their own page, in both languages', () => {
  const docs = path.resolve(pluginsDir, '..', 'site', 'src', 'content', 'docs');
  for (const [lang, title, never] of [['en', '## What a department never does', /\bnever\b/], ['it', '## Che cosa un reparto non fa mai', /\bmai\b/]]) {
    const limits = fs.readFileSync(path.join(docs, lang, 'start', 'limits.md'), 'utf8').split(title)[1].split('\n## ')[0];
    for (const id of new Set(Object.keys(ROLES).map((k) => k.split(':')[0]))) {
      const item = limits.split('\n- ').find((i) => i.includes(`\`${id}\``)) ?? '';
      assert.match(item, never, `${lang}: ${id} has no line on the limits page`);
      const page = fs.readFileSync(path.join(docs, lang, 'plugins', `${id.replace('emberdoor-', '')}.md`), 'utf8').replace(/<!-- gen:(\w+):start -->[\s\S]*?<!-- gen:\1:end -->/g, '');
      assert.match(page, never, `${lang}: ${id} has no line on its page`);
    }
  }
});
