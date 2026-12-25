/** Where a new task of the open project can go: the repository of its file, and the project of Jira when it keeps its tasks there. */
import { sourceAt, shownKey } from '../../core/tasks/create.mjs';
import { isKeyIn, isJiraPlace, jiraIn } from '../../core/tasks/jira-task.mjs';

/**
 * `{ jira, github }`, each a place, or null where the project has none. `isOnJira` is also true when its file names a site without a
 * project, or an address that is none: then the page says that something is missing, and nothing is guessed.
 */
export async function placesIn({ delivery }, folder) {
  const { state, repository } = await delivery.read(folder);
  if (state !== 'found') return { jira: null, github: null, isOnJira: false, isSite: false };
  const said = jiraIn(await delivery.text(folder));
  return { jira: said.project ? `${said.site}/${said.project}` : null, github: repository || null, isOnJira: said.state !== 'none', isSite: said.state === 'found' };
}

/** Jira always wants a type, and this app gives a new task of Jira to nobody: it is taken afterwards, on its page. */
async function jiraWay({ jira: place, isSite }, jira) {
  const about = { provider: 'jira', place };
  if (!place) return { ...about, state: isSite ? 'no-project' : 'bad-site' };
  const { state, value, reason, detail } = await jira.types(place);
  if (state === 'not-read') return { ...about, state: 'no', reason, ...(detail ? { detail } : {}) };
  if (value.length === 0) return { ...about, state: 'no', reason: 'not-allowed', detail: 'no-kind' };
  return { ...about, state: 'ok', kinds: { state: 'read', isNeeded: true, all: value }, boards: null, people: { state: 'later' } };
}

/** The one that the project keeps its tasks on comes first. Each says by itself why it cannot be read. */
export async function waysOf(given, folder, { places, jira }) {
  const at = await placesIn(given, folder);
  return { ways: await Promise.all([
    ...(at.isOnJira ? [jiraWay(at, jira)] : []),
    ...(at.github ? [places.read(at.github).then((answer) => ({ provider: 'github', place: at.github, ...answer }))] : []),
  ]) };
}

/** The address of a task, from its number alone: null for what is not one of this place. */
export function pageOf(place, number) {
  const isOne = place && (isJiraPlace(place) ? isKeyIn(place, number) : shownKey(String(number)).startsWith('#'));
  return isOne ? sourceAt(place, String(number)).url : null;
}
