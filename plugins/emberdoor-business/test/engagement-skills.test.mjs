/** The engagement skills and their two agents call a command that is there (ROADMAP M110, M111). */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { coreScript } from '../scripts/engagement.mjs';

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'biz-eng-')));
after(() => fs.rmSync(temp, { recursive: true, force: true }));
const run = (...args) => spawnSync(process.execPath, [path.join(HERE, 'scripts/engagement.mjs'), ...args], { cwd: temp, encoding: 'utf8', timeout: 20_000, input: '', env: { ...process.env, CLAUDE_PROJECT_DIR: temp, EMBERDOOR_PROJECT_DIR: temp } });
const SKILLS = { 'open-engagement': ['needed', 'open', 'check', 'change'], 'staff-engagement': ['staff'], 'review-engagement': ['check', 'needed'], 'close-engagement': ['close', 'stamp', 'causes'], 'engagement-status': ['status', 'needed', 'sweep'] };

test('the command of the core runs from here, and an agent can open a record and not accept it', () => {
  fs.mkdirSync(path.join(temp, '.emberdoor'));
  const request = path.join(temp, 'request.json');
  fs.writeFileSync(request, JSON.stringify({ title: 'Price list', request: { text: 'Prepare it.', decisionOwner: 'Ada Neri' }, departments: ['emberdoor-business'] }));
  const opened = run('open', request);
  assert.equal(opened.status, 0, opened.stdout + opened.stderr);
  assert.equal(run('accept', 'eng-0001', '--by', 'Ada Neri').status, 2);
  assert.match(run('status').stdout, /eng-0001 {2}proposed/);
  assert.match(run('close', 'eng-0001', '--check').stderr, /proposed/);
});

test('in the cache of installed plugins the highest version of the core is taken, and none is said', () => {
  const cache = path.join(temp, 'cache');
  const me = path.join(cache, 'emberdoor-business', '0.3.9');
  fs.mkdirSync(me, { recursive: true });
  assert.equal(coreScript(me), null);
  for (const v of ['0.3.9', '0.3.10', 'tmp']) { fs.mkdirSync(path.join(cache, 'emberdoor-core', v, 'scripts'), { recursive: true }); fs.writeFileSync(path.join(cache, 'emberdoor-core', v, 'scripts/engagement.mjs'), ''); }
  assert.match(coreScript(me), /0\.3\.10/);
});

test('each skill calls the script with verbs that the command has, and leaves the decision to the person', () => {
  const usage = run().stderr;
  for (const [name, verbs] of Object.entries(SKILLS)) {
    const text = fs.readFileSync(path.join(HERE, 'skills', name, 'SKILL.md'), 'utf8');
    const called = new Set([...text.matchAll(/scripts\/engagement\.mjs" ([a-z]+)/g)].map((m) => m[1]));
    for (const v of verbs) assert.ok(called.has(v), `${name} does not call ${v}`);
    for (const v of called) {
      assert.match(usage, new RegExp(` ${v}[ \\n]`), `${name}: ${v}`);
      assert.ok(!['accept', 'decline', 'outcome'].includes(v), `${name} runs ${v}, which is the person's`);
    }
    assert.match(text, /The\s+person\s+who\s+decides\s+runs/, name);
  }
  for (const agent of ['engagement-lead', 'engagement-quality-reviewer']) assert.match(fs.readFileSync(path.join(HERE, 'agents', `${agent}.md`), 'utf8'), /never (accept|run `accept`)/i, agent);
});

/** What a text asks the model to run: a full name, or a name in the `skills` of an agent, on one line or as a list. A command that "the person types" is not one. */
function callsOf(text, name) {
  const head = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '';
  const listed = /^skills:((?:.*)(?:\n[ \t]+.*|\n-[ \t].*)*)/m.exec(head)?.[1] ?? '';
  return new RegExp(`\\b${name}\\b`).test(listed) || text.replace(/\bthe\s+person\s+types\s+`[^`]*`/g, '').includes(`emberdoor-business:${name}`);
}

test('a call is seen on one line, in a list and in a sentence; what the person types is not one', () => {
  for (const text of ['---\nskills: a, staff-engagement\n---\n', '---\nskills:\n  - a\n  - staff-engagement\n---\n', '---\nskills:\n- staff-engagement\nmodel: x\n---\n', 'Run `emberdoor-business:staff-engagement`.']) assert.ok(callsOf(text, 'staff-engagement'), text);
  for (const text of ['the person types `/emberdoor-business:staff-engagement eng-0001`', '---\nskills: a\n---\nThe skill staff-engagement.', '']) assert.ok(!callsOf(text, 'staff-engagement'), text);
});

test('the person who opened an engagement is told which command comes next', () => {
  const text = fs.readFileSync(path.join(HERE, 'skills/open-engagement/SKILL.md'), 'utf8');
  for (const name of ['staff-engagement', 'review-engagement', 'close-engagement', 'engagement-status']) assert.match(text, new RegExp(`the\\s+person\\s+types\\s+\`/emberdoor-business:${name}`), name);
});

test('a skill that only the person starts is named by no other agent, skill, playbook or workflow; open-engagement is, so it stays open', () => {
  const plugins = path.join(HERE, '..');
  const files = fs.readdirSync(plugins).flatMap((p) => ['agents', 'skills', 'playbooks', 'workflows'].flatMap((d) => {
    const dir = path.join(plugins, p, d);
    return fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name)) : [];
  }));
  const texts = files.map((f) => [f, fs.readFileSync(f, 'utf8')]);
  for (const name of Object.keys(SKILLS)) {
    const own = path.join(HERE, 'skills', name) + path.sep;
    const calls = texts.filter(([f, t]) => !f.startsWith(own) && callsOf(t, name)).map(([f]) => f);
    const closed = /^disable-model-invocation: true$/m.test(fs.readFileSync(path.join(own, 'SKILL.md'), 'utf8'));
    assert.equal(closed, calls.length === 0, `${name}: called by ${calls.length} files`);
  }
});
