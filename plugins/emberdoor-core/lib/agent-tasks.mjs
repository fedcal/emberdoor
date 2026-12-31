/**
 * No agent before its task is in a catalogue (ROADMAP M110, REQ-CONS-MKT-001). Node standard library only.
 *
 * An agent cites its tasks in its body, on a line of its own: **Catalogued tasks:** `open-engagement`, `staff-engagement`.
 * They are tasks of references/tasks.json of its plugin, each with a check or a skill. The line is asked for because a skill often has the name of a
 * task, so a name in the text would not show that anybody looked for the task.
 *
 * The agents that were here before the rule wait in data/agents-without-a-task.json. That list only shrinks: `atMost` is
 * its length, so an agent added to it shows as two changes in a review. No file can stop a person who edits both.
 *
 *   agentsOf(installed)                  [{ agent, plugin, name, file }] of a Map of plugin name to folder
 *   taskProblems(installed, waiting?)    sentences; none when the rule holds
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { entry, readText, why } from './read-whole.mjs';

export const WAITING_FILE = fileURLToPath(new URL('../data/agents-without-a-task.json', import.meta.url));
const NAME = path.basename(WAITING_FILE);
const CATALOGUE = 'references/tasks.json';
const CITATION = /^\*\*Catalogued tasks:\*\*(.*)$/gm;

export function agentsOf(installed) {
  return [...installed].flatMap(([plugin, at]) => {
    const dir = path.join(at, 'agents');
    return entry(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => ({ agent: `${plugin}:${f.slice(0, -3)}`, plugin, name: f, file: path.join(dir, f) })) : [];
  });
}

const cited = (text) => [...text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').matchAll(CITATION)].flatMap(([, rest]) => [...rest.matchAll(/`([^`]+)`/g)].map((m) => m[1]));

/** The catalogue of one plugin: { ids, done }, `done` with a check or a skill; { ids: null } with none; or a problem when it cannot be read. */
function catalogue(plugin, at) {
  const file = path.join(at, CATALOGUE);
  if (!entry(file)) return { ids: null, problems: [] };
  try {
    const { tasks } = JSON.parse(readText(file));
    if (!Array.isArray(tasks)) throw new Error('it has no "tasks" list');
    const has = (t, ...types) => (t.assets ?? []).some((a) => types.includes(a.type));
    const alone = tasks.filter((t) => has(t, 'agent') && !has(t, 'check', 'skill'));
    return { ids: new Set(tasks.map((t) => t.id)), done: new Set(tasks.filter((t) => has(t, 'check', 'skill')).map((t) => t.id)), problems: alone.map((t) => `the task ${t.id} of ${plugin} names an agent, and no check or skill`) };
  } catch (e) { return { ids: new Set(), unread: true, problems: [`${plugin}/${CATALOGUE} cannot be read (${e instanceof SyntaxError ? 'not JSON' : why(e)})`] }; }
}

export function taskProblems(installed, waitingFile = WAITING_FILE) {
  const { atMost, agents: waiting } = JSON.parse(readText(waitingFile));
  const books = new Map([...installed].map(([plugin, at]) => [plugin, catalogue(plugin, at)]));
  const out = [...books.values()].flatMap((b) => b.problems);
  const agents = agentsOf(installed);
  const settled = new Set();
  for (const { agent, plugin, name, file } of agents) {
    const { ids, done, unread } = books.get(plugin);
    if (unread) continue;
    const at = `${plugin}/agents/${name}`;
    const tasks = cited(readText(file));
    if (!tasks.length) {
      if (!waiting.includes(agent)) out.push(`${at} cites no task of the catalogue of ${plugin}: put the task in ${plugin}/${CATALOGUE} with its check or skill, and name it in the agent on the line **Catalogued tasks:**`);
    } else if (!ids) out.push(`${at} cites a task of ${plugin}/${CATALOGUE}, which does not exist`);
    else {
      const wrong = tasks.filter((t) => !ids.has(t));
      out.push(...wrong.map((t) => `${at} cites the task ${t}, which is not in ${plugin}/${CATALOGUE}`));
      const empty = tasks.filter((t) => ids.has(t) && !done.has(t));
      out.push(...empty.map((t) => `${at} cites the task ${t}, which has no check and no skill: write one of the two first`));
      if (!wrong.length && !empty.length) settled.add(agent);
    }
  }
  const here = new Set(agents.map((a) => a.agent));
  const size = `${NAME} holds ${waiting.length} agent${waiting.length === 1 ? '' : 's'} and allows ${atMost}`;
  return [
    ...out,
    ...waiting.filter((a) => settled.has(a)).map((a) => `${a} now cites a task: take it off ${NAME}`),
    ...waiting.filter((a) => !here.has(a)).map((a) => `${a} is no longer an agent: take it off ${NAME}`),
    ...waiting.filter((a, i) => waiting.indexOf(a) !== i).map((a) => `${a} is listed twice in ${NAME}`),
    ...(waiting.length > atMost ? [`${size}: it can only shrink`] : []),
    ...(waiting.length < atMost ? [`${size}: lower "atMost" to ${waiting.length}`] : []),
  ];
}
