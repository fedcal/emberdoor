/**
 * The email and the name of a key, for the site that the open project names. **They come from the person and never from a file of the
 * project**: who chooses the name chooses which secret goes to the site as a password (interface 2.3). So the question of the system
 * says the site too, and what was given for one site serves no other. The key itself is refused when it is typed here.
 * `jira.forget` takes both away from this computer, also for a site that the project does not name any more, and stops a check of that
 * site. A write is left to end. The key and the file of the project stay as they are.
 *
 * Jira is asked only by `jira.check`, after a press. `jira.read` says what is known already, whichever part had asked.
 */
import { createJiraProgram } from '../../computer/tasks/jira-program.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { commandFor, splitKey, whyOf } from '../../core/tasks/jira-link.mjs';
import { jiraIn, problemsOfSignIn, SIGN_INS, signInFrom, signInsBeside } from '../../core/tasks/jira-task.mjs';
import { createRecords } from '../../services/records.mjs';

const FORMAT = 1;
/** Where a person makes a key, and takes one back. */
const KEYS_PAGE = 'https://id.atlassian.com/manage-profile/security/api-tokens';
/** Each one may make the system ask the person to unlock the store. */
const SELDOM = { most: 10, within: 60_000 };
const isText = (value) => typeof value === 'string' && value.length <= 400;

/**
 * What is known here of the connection: `{ state, site?, project?, platform?, email?, key?, last?, answeredAt?, others? }`. `others` are
 * the sites that are remembered and not named by the project, when there are any.
 */
function createReading({ delivery, dataStore, workbench, jiraSeen }) {
  const siteOf = async (folder) => jiraIn(await delivery.text(folder));
  async function here(folder) {
    const said = await siteOf(folder);
    if (said.state !== 'found') return { state: said.state };
    const { platform } = await workbench.describe({ project: folder });
    if (platform === 'win32') return { state: 'not-on-windows' };
    const { site, project } = said;
    if (project === null) return { state: 'no-project', site };
    const signIn = signInFrom((await dataStore.read(SIGN_INS, site)).content, site);
    const { last, answeredAt } = signIn ? await jiraSeen.of(site) : { last: null, answeredAt: null };
    // What was answered about another project of the same site says nothing of this one. What was said of the key does.
    const isElsewhere = last?.place && last.place !== `${site}/${project}` && (last.state === 'answered' || whyOf(last) === 'blind');
    return { state: 'found', site, project, platform, email: signIn?.email ?? null, key: signIn?.key ?? null, last: isElsewhere ? { state: 'asked', at: last.at } : last, answeredAt };
  }
  async function read(folder) {
    const said = await here(folder);
    if (said.state === 'not-on-windows') return said;
    const others = signInsBeside(await dataStore.list(SIGN_INS), said.site ?? null);
    if (others.length === 0) return said;
    const { platform } = await workbench.describe({ project: folder });
    return { ...said, platform, others };
  }
  return { siteOf, read };
}

/** One check at a time. The person can stop it, and another project ends it. */
function createChecking({ project, program, read }) {
  let going = null;
  const ask = limited(program.abilities, SELDOM);
  return {
    async check(folder) {
      const before = await read(folder);
      if (before.state !== 'found' || !before.email) return { said: before, isStopped: false };
      const mine = new AbortController();
      going = { site: before.site, stop: () => mine.abort() };
      try {
        const answer = await ask(`${before.site}/${before.project}`, AbortSignal.any([mine.signal, project.left()]));
        return { said: await read(folder), isStopped: answer.state === 'not-read' && answer.reason === 'stopped' };
      } finally { going = null; }
    },
    stop: () => going?.stop(),
    /** Only when it is this site that is asked. */
    stopFor(site) { if (going?.site === site) going.stop(); },
  };
}

/** Keeping an email with the name of a key, and forgetting them. Each asks the person first. */
function createKeeping({ project, dataStore, askToConfirm, jiraSeen }, { siteOf, read }, checking) {
  const records = createRecords(dataStore, { collection: SIGN_INS, format: FORMAT });

  async function save(request) {
    const { email, key, site } = request;
    const folder = project.seen(request);
    const said = await read(folder);
    if (said.state === 'not-on-windows') return { outcome: 'not-on-windows' };
    // The page was about one site, and the file of the project may have been changed to name another one since.
    if (said.state !== 'found' || said.site !== site) return { outcome: 'other-site' };
    const value = { email: email.trim(), key: key.trim() };
    const problems = problemsOfSignIn(value);
    if (problems.length > 0) return { outcome: 'refused', problems };
    const lines = [['confirm.jira.site', { site }], ['confirm.jira.email', { email: value.email }], ['confirm.jira.key', { key: splitKey(value.key).name }], ['confirm.jira.explain']];
    if (!await askToConfirm({ title: ['confirm.jira.title'], lines, button: ['confirm.jira.button'], no: ['confirm.jira.no'] })) return { outcome: 'cancelled' };
    project.seen(request);
    await records.save(site, value);
    await jiraSeen.clear(site);
    return { outcome: 'written' };
  }

  async function forget(request) {
    const { site } = request;
    const said = await siteOf(project.seen(request));
    // Also one that this app cannot read goes away: nothing of it is wanted any more.
    if ((await dataStore.read(SIGN_INS, site)).state === 'absent') return { outcome: said.state === 'found' && said.site === site ? 'nothing' : 'other-site' };
    const lines = [['confirm.jira.forget.what'], ['confirm.jira.forget.site', { site }], ['confirm.jira.forget.tasks'], ['confirm.jira.forget.key']];
    if (!await askToConfirm({ title: ['confirm.jira.forget.title'], lines, button: ['confirm.jira.forget.button'], no: ['confirm.jira.forget.no'] })) return { outcome: 'cancelled' };
    project.seen(request);
    await dataStore.remove(SIGN_INS, site);
    await jiraSeen.clear(site);
    checking.stopFor(site);
    return { outcome: 'forgotten' };
  }
  return { save, forget };
}

/** `jira` is for the tests. */
export function commands(given, { jira = createJiraProgram } = {}) {
  const { project, copyText, openListed } = given;
  const reading = createReading(given);
  const { read } = reading;
  const checking = createChecking({ project, program: jira(given), read });
  const { save, forget } = createKeeping(given, reading, checking);

  return {
    'jira.read': async (request) => read(project.seen(request)),
    'jira.save': project.changing(async (request) => {
      if (![request.email, request.key, request.site].every(isText)) throw new CommandError('unexpected');
      return save(request);
    }),
    'jira.check': project.changing(async (request) => checking.check(project.seen(request))),
    'jira.stop': async (request) => { project.seen(request); checking.stop(); },
    'jira.forget': project.changing(async (request) => {
      if (!isText(request.site)) throw new CommandError('unexpected');
      return forget(request);
    }),
    /** The window sends what the command is made of, never a text to copy. */
    'jira.copy': async (request) => {
      const { platform } = await given.workbench.describe({ project: project.seen(request) });
      const command = isText(request.email) && isText(request.key) ? commandFor('store', { platform, email: request.email, key: request.key }) : null;
      if (!command) throw new CommandError('unexpected');
      await copyText(command);
    },
    'jira.keys': async () => openListed(KEYS_PAGE),
  };
}
