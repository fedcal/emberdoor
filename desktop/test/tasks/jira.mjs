/**
 * An invented Jira behind the real program of the product, for the tests of the app: only the calls of the network and the key are
 * invented (plugins/emberdoor-pmo/test/jira-stand-in.mjs), so an answer that the program changes is seen here. Nothing is started:
 * `startProgram` calls the program as a function, and answers as src/computer/tasks/program.mjs does.
 */
import { stand } from '../../../plugins/emberdoor-pmo/test/jira-stand-in.mjs';
import { createMemoryStore } from '../memory-store.mjs';

export { ago, KEY, ME, NOW, PAIR } from '../../../plugins/emberdoor-pmo/test/jira-stand-in.mjs';
export const SITE = 'example.atlassian.net';
export const JIRA_PLACE = `${SITE}/PRE`;
export const JIRA_TASK = `jira:${JIRA_PLACE}#PRE-70`;
export const SIGN_IN = Object.freeze({ email: 'me@example.com', key: 'env:TEST_JIRA_KEY' });
export const fileOf = (tracker = {}) => JSON.stringify({ tracker: { provider: 'jira', site: `https://${SITE}`, project: 'PRE', ...tracker } });
export const INSTALLED = Object.freeze({ id: 'emberdoor-pmo@emberdoor', installPath: '/home/person/.claude/plugins/pmo', enabled: true });
const CODES = { ok: 0, done: 0, partial: 3, unknown: 3 };
const PRINTED = { code: 0, stderr: '', reason: null };

/**
 * `given` is what the adapters get. `list` is what Claude Code says of the plugins, or null for no answer; `has` are the programs
 * of this computer. `ends(answer, input)` changes how one run ends: what it printed, its code, or why it was stopped.
 */
export async function jiraApp({ file = fileOf(), signIn = SIGN_IN, list = [INSTALLED], has = ['node', 'claude'], faults, ends = (answer) => answer, folder = '/work/orders', platform = 'linux' } = {}) {
  const site = await stand(faults);
  const memory = createMemoryStore();
  if (signIn) await memory.store.write('jira', SITE, { format: 1, id: SITE, value: signIn });
  const asked = [];
  const run = async (program, args) => {
    if (args[0] === '--version') return { ...PRINTED, stdout: '24.1.0' };
    return list === null ? { ...PRINTED, code: null, stdout: '', reason: 'timeout' } : { ...PRINTED, stdout: JSON.stringify(list) };
  };
  const files = {
    isFile: async (one) => has.some((name) => one === `/bin-of-the-person/${name}`), isWithin: async () => false, samePlace: async (one, other) => one === other,
    resolveInside: async (inside, one) => (one.startsWith(`${inside}/`) ? one : null),
  };
  const given = {
    env: {}, project: { folder: () => folder }, dataStore: memory.store, delivery: { text: async () => file, read: async () => ({ state: 'found', repository: 'example/orders' }) },
    workbench: { describe: async () => ({ env: { PATH: '/bin-of-the-person' }, searchPath: '/bin-of-the-person', platform, home: '/home/person', files, run, pluginsDirectory: '/home/person/.claude/plugins' }) },
  };
  async function startProgram(program, args, { input, started = () => {}, ...how }) {
    asked.push({ program, args, input: JSON.parse(input), how });
    started(4711);
    const answer = await site.run(JSON.parse(input));
    return ends({ code: CODES[answer.call?.outcome ?? answer.state] ?? 2, stdout: `${JSON.stringify(answer)}\n`, stderr: '', reason: null, program: 4711 }, JSON.parse(input));
  }
  return { ...site, given, memory, asked, startProgram, now: () => new Date(site.jira.now) };
}
/** One of them for one test, closed whatever happens. */
export const withJiraApp = (options, body) => async () => { const app = await jiraApp(options); try { await body(app); } finally { app.close(); } };
