/**
 * The skills that work for an accountant, an auditor, a buyer or an adviser start from accepted work (FIN-005): their first
 * step asks `engagement ready`, before any other command. A new skill of these departments has to do the same.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEPARTMENTS = ['accounting', 'tax', 'assurance', 'deals', 'risk'];
const skillsOf = (d) => fs.readdirSync(path.join(PLUGINS, `emberdoor-${d}/skills`)).map((s) => [d, s]);
const SKILLS = [...DEPARTMENTS.flatMap(skillsOf), ['legal', 'entity-register']];
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ready-')));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
fs.mkdirSync(path.join(tmp, '.emberdoor'));
fs.writeFileSync(path.join(tmp, '.emberdoor', 'config.json'), '{}');

const script = path.join(PLUGINS, 'emberdoor-core/scripts/engagement.mjs');
const ready = (department, home = tmp) => {
  const r = spawnSync(process.execPath, [script, 'ready', department], { cwd: tmp, encoding: 'utf8', timeout: 30_000, env: { ...process.env, CLAUDE_PROJECT_DIR: tmp, EMBERDOOR_PROJECT_DIR: tmp, HOME: home, USERPROFILE: home } });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
};

for (const [department, skill] of SKILLS) {
  test(`${department}:${skill} asks first whether the work is agreed, and stops when it is not`, () => {
    const body = fs.readFileSync(path.join(PLUGINS, `emberdoor-${department}/skills/${skill}/SKILL.md`), 'utf8').split(/^---$/m).slice(2).join('---');
    const asked = body.indexOf(`\`engagement ready ${department}\``);
    assert.ok(asked > 0, 'the skill never asks');
    const command = body.search(/emberdoor\.mjs |node "|```bash/);
    assert.ok(command === -1 || asked < command, 'another command comes first');
    const step = body.slice(asked, body.indexOf('\n\n', asked));
    assert.match(step, /\/emberdoor-core:contracts/);
    assert.match(step, /stop/i);
    assert.match(step, /missing/);
    assert.match(step, /not tied to an engagement/);
  });
}

test('with no accepted engagement the answer is 2, with the fields it needs, for each of these departments', () => {
  for (const department of [...DEPARTMENTS, 'legal']) {
    const r = ready(department);
    assert.equal(r.code, 2, r.text);
    for (const field of ['requester', 'purpose', 'entity', 'jurisdictions', 'period']) assert.match(r.text, new RegExp(field));
  }
});

test('without emberdoor-business the answer is 0, and says that the work is not tied to an engagement', () => {
  const home = path.join(tmp, 'home');
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
  const enable = (business) => fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-tax@emberdoor': true, 'emberdoor-business@emberdoor': business } }));
  enable(false);
  const r = ready('tax', home);
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /may start.*not tied to an engagement/);
  const asked = path.join(tmp, '.emberdoor', 'engagements');
  fs.mkdirSync(asked);
  fs.writeFileSync(path.join(asked, 'eng-0001.json'), '{');
  assert.equal(ready('tax', home).code, 2, 'a record that cannot be read may name this department');
  fs.rmSync(asked, { recursive: true });
  enable(true);
  assert.equal(ready('tax', home).code, 2);
});

test('where the project does not ask for engagements the answer is 0 and says so; where it asks, 2 stays', () => {
  const rules = path.join(tmp, '.emberdoor', 'engagement-rules.json');
  fs.writeFileSync(rules, JSON.stringify({ intake: 'off' }));
  const off = ready('tax');
  assert.deepEqual([off.code, /intake is off.*not tied to an engagement/.test(off.text)], [0, true], off.text);
  for (const intake of ['suggest', 'require']) {
    fs.writeFileSync(rules, JSON.stringify({ intake }));
    const on = ready('tax');
    assert.deepEqual([on.code, /It must say: .*jurisdictions/.test(on.text)], [2, true], on.text);
  }
  fs.rmSync(rules);
});

test('the command the skills name is in the list of the contracts skill', () => {
  assert.match(fs.readFileSync(path.join(PLUGINS, 'emberdoor-core/skills/contracts/SKILL.md'), 'utf8'), /scripts\/engagement\.mjs" ready <department>/);
});
