/** The computer's side of a new task (slice W3) over the real store, history and writes, and an invented GitHub. */
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { createGithubPlaces } from '../../src/computer/tasks/github-places.mjs';
import { createGithubWrite } from '../../src/computer/tasks/github-write.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { localTask } from '../../src/core/tasks/create.mjs';
import { taskOfIssue } from '../../src/core/tasks/github-task.mjs';
import { commands } from '../../src/parts/taskCreate/computer.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { createWrites } from '../../src/services/tasks/writes.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { createGithub, givenOf, PLACE } from './github.mjs';

export const PROJECT = '/work/orders';
export const DRAFT = { title: 'Mark who did not come', text: 'On paper today.', first: 'The day shows it', second: 'It can be searched' };
export const BOARD = { id: 'PVT_1', status: 'To do' };
export const MINE = localTask('LOCAL-t7kq4m', DRAFT);

/** An app over an invented GitHub. `again()` is the same computer after the app was started anew. */
export function setup({ memory = createMemoryStore(), github = createGithub(), repository = PLACE } = {}) {
  const now = () => new Date(github.clock.at);
  const said = { answers: [], dialogs: 0, told: [], opened: [], during: () => {}, whileReading: async () => {} };
  let open = PROJECT;
  let leave = new AbortController();
  const project = {
    folder: () => open, need: () => open, left: () => leave.signal, changing: (act) => act,
    seen(request) { if (request?.project !== open) throw new CommandError('other-project'); return open; },
  };
  const given = { ...givenOf(), project };
  const history = createHistory({ dataStore: memory.store, now });
  const store = createStore({ dataStore: memory.store, project, digest: createDigest() });
  const askToConfirm = async () => { said.dialogs += 1; await said.during(said.dialogs); return said.answers.length > 0 ? said.answers.shift() : true; };
  const writes = createWrites({ dataStore: memory.store, askToConfirm, githubWrite: createGithubWrite(given, { startProgram: github.startProgram, now, wait: async () => {} }), project, tasks: { history, store }, now, uptime: () => said.uptime ?? 0 });
  const platform = { read: async (id) => {
    await said.whileReading();
    if (said.cannotRead) throw new Error('no');
    const issue = github.issues.get(Number(id.split('#')[1]));
    return { state: 'ok', value: taskOfIssue({ ...issue, html_url: `https://github.com/${PLACE}/issues/${issue.number}`, comments: 0 }, { repository: PLACE, at: github.at() }) };
  } };
  const letters = '23456789bcdf';
  let count = 0;
  const all = commands({
    ...given, tasks: { store, history, writes }, tell: (name) => said.told.push(name), issueWords: (number) => ({ conditions: 'It is done when', partOf: number && `Part of ${number}` }),
    delivery: { read: async () => (repository ? { state: 'found', repository } : { state: 'absent' }), text: async () => null }, openListed: async (page) => { said.opened.push(page); return page; },
  }, { places: createGithubPlaces(given, { startProgram: github.startProgram, now }), platforms: { github: platform }, draw: () => { count += 1; return `${letters[count % 12]}${letters[Math.floor(count / 12)]}222`; } });
  const run = (name, more = {}) => all[`taskCreate.${name}`]({ project: open, provider: 'github', ...more });
  const keys = async () => (await store.entries()).tasks.map(({ key }) => key).toSorted();
  return {
    github, memory, said, store, history, writes, run, keys, again: () => setup({ memory, github, repository }),
    openOther() { leave.abort(); leave = new AbortController(); open = '/work/other'; },
    /** From now on nothing can be written in the collections that begin so, until the answer is called. */
    fullDisk(...names) {
      const { write } = memory.store;
      memory.store.write = async (collection, ...rest) => { if (names.some((name) => collection.startsWith(name))) throw new Error('ENOSPC'); return write(collection, ...rest); };
      return () => { memory.store.write = write; };
    },
    async press(more = {}) { const answer = await run('prepare', { draft: DRAFT, ...more }); return answer.state === 'ready' ? run('send', { previewId: answer.preview.id }) : answer; },
  };
}
/** Each time that GitHub was asked to make an issue. */
export const issues = ({ github }) => github.sent.filter(([method, path]) => method === 'POST' && path.endsWith('/issues'));
