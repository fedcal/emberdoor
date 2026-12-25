/** What the parts of the app are given when the project keeps its tasks on the invented Jira: the real store, history and writes over a disk in memory. */
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { createJiraProgram } from '../../src/computer/tasks/jira-program.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { createWrites } from '../../src/services/tasks/writes.mjs';
import { testHost } from '../host.mjs';
import { jiraApp } from './jira.mjs';

export { JIRA_PLACE, JIRA_TASK, KEY, ME, SITE } from './jira.mjs';
export const FOLDER = '/work/orders';
const HAVE = { havePermission: true };
export const answers = (value, status = 200) => (res) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); };
/** This account may do everything that the app can do there. */
export const ALLOWED = { 'GET /mypermissions': answers({ permissions: { BROWSE_PROJECTS: HAVE, TRANSITION_ISSUES: HAVE, ASSIGN_ISSUES: HAVE, ADD_COMMENTS: HAVE, CREATE_ISSUES: HAVE } }) };
/** An issue as the search of Jira gives it. */
export const issue = (n, status = 'To Do') => ({ id: String(n), key: `PRE-${n}`, fields: { summary: `Task ${n}`, description: null, status: { name: status }, assignee: null, labels: [], fixVersions: [], attachment: [] } });
export const listOf = (...issues) => ({ 'GET /search/jql': answers({ isLast: true, issues }) });

/** `run(commands)` gives a part's commands about the project that is open; `said.answers` are those of the person, else yes. */
export async function onJira({ faults, repository = null, ...options } = {}) {
  const site = await jiraApp({ ...options, faults: { ...ALLOWED, ...faults } });
  const said = { dialogs: [], answers: [], told: [] };
  const left = new AbortController();
  const project = {
    folder: () => FOLDER, need: () => FOLDER, left: () => left.signal, changing: (act) => act,
    seen(request) { if (request?.project !== FOLDER) throw new CommandError('other-project'); return FOLDER; },
  };
  const dataStore = site.memory.store;
  const jira = createJiraProgram(site.given, { startProgram: site.startProgram, now: site.now, isRunning: () => false });
  const history = createHistory({ dataStore, now: site.now });
  const store = createStore({ dataStore, project, digest: createDigest() });
  const askToConfirm = async (dialog) => { said.dialogs.push(dialog); return said.answers.length > 0 ? said.answers.shift() : true; };
  const writes = createWrites({ dataStore, askToConfirm, jiraProgram: jira, project, tasks: { history, store }, now: site.now });
  const delivery = { ...site.given.delivery, read: async () => ({ state: 'found', repository }) };
  const given = testHost({ ...site.given, project, delivery, askToConfirm, tell: (name) => said.told.push(name), translate: () => (key) => key, tasks: { store, history, writes } });
  const run = (commands) => (name, more = {}) => commands[name]({ project: FOLDER, ...more });
  return { site, jira, given, store, history, writes, said, run, close: site.close };
}
export const withPages = (options, body) => async () => { const it = await onJira(options); try { await body(it); } finally { it.close(); } };
