/**
 * The email and the name of a key, for the site that the open project names. **They come from the person and never from a file of the
 * project**: who chooses the name chooses which secret goes to the site as a password (interface 2.3). So the question of the system
 * says the site too, and what was given for one site serves no other. The key itself is refused when it is typed here.
 * `jira.forget` takes both away from this computer. The key and the file of the project stay as they are.
 */
import { CommandError } from '../../core/command-error.mjs';
import { jiraIn, problemsOfSignIn, SIGN_INS, signInFrom } from '../../core/tasks/jira-task.mjs';
import { createRecords } from '../../services/records.mjs';

const FORMAT = 1;
const isText = (value) => typeof value === 'string' && value.length <= 400;

export function commands({ project, delivery, dataStore, askToConfirm, workbench }) {
  const records = createRecords(dataStore, { collection: SIGN_INS, format: FORMAT });
  const siteOf = async (folder) => jiraIn(await delivery.text(folder));
  const isOnWindows = async (folder) => (await workbench.describe({ project: folder })).platform === 'win32';

  return {
    'jira.read': async (request) => {
      const folder = project.seen(request);
      const said = await siteOf(folder);
      if (said.state !== 'found') return { state: said.state };
      if (await isOnWindows(folder)) return { state: 'not-on-windows' };
      const signIn = signInFrom((await dataStore.read(SIGN_INS, said.site)).content, said.site);
      return { state: 'found', site: said.site, project: said.project, email: signIn?.email ?? null, key: signIn?.key ?? null };
    },
    'jira.save': project.changing(async (request) => {
      const { email, key, site } = request;
      if (![email, key, site].every(isText)) throw new CommandError('unexpected');
      const folder = project.seen(request);
      const said = await siteOf(folder);
      // The page was about one site, and the file of the project may have been changed to name another one since.
      if (said.state !== 'found' || said.site !== site) return { outcome: 'other-site' };
      if (await isOnWindows(folder)) return { outcome: 'not-on-windows' };
      const value = { email: email.trim(), key: key.trim() };
      const problems = problemsOfSignIn(value);
      if (problems.length > 0) return { outcome: 'refused', problems };
      const lines = [['confirm.jira.site', { site }], ['confirm.jira.email', { email: value.email }], ['confirm.jira.key', { key: value.key }], ['confirm.jira.explain']];
      if (!await askToConfirm({ title: ['confirm.jira.title'], lines, button: ['confirm.jira.button'] })) return { outcome: 'cancelled' };
      project.seen(request);
      await records.save(site, value);
      return { outcome: 'written' };
    }),
    'jira.forget': project.changing(async (request) => {
      const { site } = request;
      if (!isText(site)) throw new CommandError('unexpected');
      const said = await siteOf(project.seen(request));
      if (said.state !== 'found' || said.site !== site) return { outcome: 'other-site' };
      // Also one that this app cannot read goes away: nothing of it is wanted any more.
      if ((await dataStore.read(SIGN_INS, site)).state === 'absent') return { outcome: 'nothing' };
      const lines = [['confirm.jira.forget.what', { site }], ['confirm.jira.forget.stays']];
      if (!await askToConfirm({ title: ['confirm.jira.forget.title'], lines, button: ['confirm.jira.forget.button'] })) return { outcome: 'cancelled' };
      project.seen(request);
      await dataStore.remove(SIGN_INS, site);
      return { outcome: 'forgotten' };
    }),
  };
}
