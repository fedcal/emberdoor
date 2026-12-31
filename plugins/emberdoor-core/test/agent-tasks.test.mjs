/** No agent before its task is in a catalogue (ROADMAP M110, REQ-CONS-MKT-001). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { taskProblems, WAITING_FILE } from '../lib/agent-tasks.mjs';
import { directory } from '../lib/departments.mjs';

const pluginsDir = fileURLToPath(new URL('../..', import.meta.url));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasks-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const put = (rel, body) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof body === 'string' ? body : JSON.stringify(body)); return f; };
const CHECK = { type: 'check', path: 'scripts/x.mjs' };
let n = 0;
/** One plugin `desk` with these agents, this catalogue (null: none) and this list of agents that wait. */
function problems(agents, { tasks = [{ id: 'count-stock', assets: [CHECK] }], waiting = [], atMost = waiting.length } = {}) {
  const at = `p${n += 1}`;
  for (const [name, body] of Object.entries(agents)) put(`${at}/desk/agents/${name}.md`, `---\nname: ${name}\nskills: [count-stock]\n---\n\n# ${name}\n\n${body}\n`);
  if (tasks) put(`${at}/desk/references/tasks.json`, typeof tasks === 'string' ? tasks : { tasks });
  return taskProblems(new Map([['desk', path.join(root, at, 'desk')]]), put(`${at}/waiting.json`, { _comment: 'x', atMost, agents: waiting }));
}
const CITES = '**Catalogued tasks:** `count-stock`';

test('an agent that cites a task of its catalogue passes, and so does a department with a catalogue and no agent', () => {
  assert.deepEqual(problems({ clerk: CITES }), []);
  assert.deepEqual(problems({}), []);
});

test('a new agent that cites no task is refused with its path and department; the name of a skill is not a citation', () => {
  for (const body of ['Nothing.', 'Use the `count-stock` skill.', '**Catalogued tasks:** none']) {
    const [only, ...more] = problems({ clerk: body });
    assert.match(only, /desk\/agents\/clerk\.md cites no task of the catalogue of desk/);
    assert.deepEqual(more, []);
  }
});

test('a task that is not in the catalogue, a catalogue that is not there and one that cannot be read are named', () => {
  assert.match(problems({ clerk: '**Catalogued tasks:** `count-stock`, `count-money`' }).join(), /clerk\.md cites the task count-money, which is not in desk\/references\/tasks\.json/);
  assert.match(problems({ clerk: CITES }, { tasks: null }).join(), /desk\/references\/tasks\.json, which does not exist/);
  assert.match(problems({ clerk: CITES }, { tasks: '{' }).join(), /desk\/references\/tasks\.json cannot be read/);
});

test('a task with an agent and no check and no skill is refused', () => {
  const agent = { type: 'agent', path: 'agents/clerk.md' };
  assert.match(problems({ clerk: CITES }, { tasks: [{ id: 'count-stock', assets: [agent] }] }).join(), /the task count-stock of desk names an agent, and no check or skill/);
  assert.deepEqual(problems({ clerk: CITES }, { tasks: [{ id: 'count-stock', assets: [agent, CHECK] }] }), []);
});

test('a cited task with no check and no skill is refused, also beside one that has them', () => {
  const tasks = [{ id: 'count-stock', assets: [] }, { id: 'count-money' }, { id: 'count-boxes', assets: [CHECK] }];
  for (const id of ['count-stock', 'count-money']) {
    for (const line of [`\`${id}\``, `\`count-boxes\`, \`${id}\``]) {
      const said = problems({ clerk: `**Catalogued tasks:** ${line}` }, { tasks });
      assert.deepEqual([said.length, said[0].includes(`clerk.md cites the task ${id}, which has no check and no skill`)], [1, true], line);
    }
  }
  assert.deepEqual(problems({ clerk: '**Catalogued tasks:** `count-boxes`' }, { tasks }), []);
});

test('the list of agents that wait only shrinks: one that cites a task, one that is gone and one listed twice must leave it', () => {
  assert.deepEqual(problems({ clerk: 'Nothing.' }, { waiting: ['desk:clerk'] }), []);
  assert.match(problems({ clerk: CITES }, { waiting: ['desk:clerk'] }).join(), /desk:clerk now cites a task: take it off/);
  assert.match(problems({}, { waiting: ['desk:clerk'] }).join(), /desk:clerk is no longer an agent: take it off/);
  assert.match(problems({ clerk: 'Nothing.' }, { waiting: ['desk:clerk', 'desk:clerk'] }).join(), /desk:clerk is listed twice/);
  assert.match(problems({ clerk: 'Nothing.' }, { waiting: ['desk:clerk'], atMost: 0 }).join(), /holds 1 agent and allows 0: it can only shrink/);
  assert.match(problems({ clerk: CITES }, { atMost: 1 }).join(), /holds 0 agents and allows 1: lower "atMost" to 0/);
});

test('the list we ship says first what it is and which box it holds open, and the directory applies it', () => {
  const [first] = fs.readFileSync(WAITING_FILE, 'utf8').split('\n');
  assert.match(first, /cite no catalogued task.*M110.*REQ-CONS-MKT-001.*empty/);
  assert.deepEqual(directory({ root, pluginsDir, enabled: null, source: true }).problems, []);
  const { agents } = JSON.parse(fs.readFileSync(WAITING_FILE, 'utf8'));
  assert.ok(!agents.includes('emberdoor-business:engagement-lead'), 'an agent written with its task is not on it');
  const less = put('less.json', { _comment: 'x', atMost: agents.length - 1, agents: agents.slice(1) });
  assert.match(directory({ root, pluginsDir, enabled: null, source: true, waiting: less }).problems.join(), /cites no task of the catalogue/);
});
