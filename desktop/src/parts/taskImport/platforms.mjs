/** From where the tasks of a project can come: GitHub, by its repository, and Jira, when its file names a site. Each place is of one of the two. */
import { plain } from '../../core/plain.mjs';
import { isJiraPlace, jiraIn, whyNotRead } from '../../core/tasks/jira-task.mjs';

const NONE = Object.freeze({ recent: null, all: null });
const repositoryOf = (place) => place.split('/projects/')[0];
export const platformOf = (place) => (isJiraPlace(place) ? 'jira' : 'github');
/** How the ids of the tasks of a place begin, in small letters. */
export const prefixOf = (place) => (isJiraPlace(place) ? `jira:${place}#` : `github:${repositoryOf(place)}#`).toLowerCase();
/** What a list was read from: the page says something else of each. */
export const sourceOf = (place) => (isJiraPlace(place) ? 'jira-project' : place.includes('/projects/') ? 'project' : 'issues');

/** Of Jira, the page that can help: where plugins are, or how it is connected. Waiting or trying again helps with the rest. */
const HELP = Object.freeze({ 'plugin-missing': 'plugins', 'bad-site': 'connect', 'no-key-name': 'connect', 'key-not-found': 'connect', 'key-refused': 'connect', 'store-not-read': 'connect', 'other-site': 'connect' });
function failureOf(provider, answer) {
  const reason = whyNotRead(answer);
  return { provider, reason, help: HELP[reason] ?? null };
}

/** `{ places, at, reason, many }` of GitHub, where `reason` says why its boards are not there; or `{ failure }`. */
async function ofGithub({ places, count }) {
  const answer = await places();
  if (answer.state === 'not-read') return { failure: failureOf('github', answer) };
  const issues = answer.value.find(({ kind }) => kind === 'issues');
  return { places: answer.value, at: answer.at, reason: answer.reason ?? null, many: issues && count ? await count(issues.id) : NONE };
}

async function ofJira({ places }) {
  const answer = await places();
  return answer.state === 'not-read' ? { failure: failureOf('jira', answer) } : { places: answer.value, at: answer.at, reason: null, many: NONE };
}

/**
 * What can be imported from. The one that the project keeps its tasks on comes first. When only one of the two answers, the page has
 * its places and says why the other is not there: nothing that is missing is left unsaid.
 */
export async function waysOf(folder, delivery, { github, jira }) {
  const { state, repository } = await delivery.read(folder);
  if (state !== 'found') return { state: 'no-platform' };
  const isOnJira = jiraIn(await delivery.text(folder)).state !== 'none';
  if (!repository && !isOnJira) return { state: 'no-platform' };
  const asked = await Promise.all([...(isOnJira ? [ofJira(jira)] : []), ...(repository ? [ofGithub(github)] : [])]);
  const read = asked.filter(({ places }) => places);
  const [failure = null] = asked.flatMap((one) => one.failure ?? []);
  if (read.length === 0) return { state: 'failed', ...failure };
  return {
    state: 'read', repository: repository ? plain(repository) : null, at: read[0].at, failure,
    reason: read.at(-1).reason, many: read.at(-1).many,
    places: read.flatMap((one) => one.places.map(({ id, name, kind }) => ({ id, name: plain(name), kind, provider: platformOf(id), at: one.at }))),
  };
}
