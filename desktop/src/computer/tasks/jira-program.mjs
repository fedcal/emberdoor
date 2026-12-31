/**
 * Jira for the app: the reading half of a `TaskPlatform` (interface 2.1) and, under `writes`, a `PlatformWriter` (2.2). Both ask the
 * program of the product, which alone holds the key (jira-tool.mjs). What it answers is believed only in the forms of
 * core/tasks/jira-task.mjs.
 *
 * Besides the interface it has what only Jira needs: `types`, the kinds of a new task, and `transitions`, the steps that Jira offers
 * now for one task. Jira gives no list of all its states that this program reads.
 */
import { jiraIn, jiraNotRead, readingFrom } from '../../core/tasks/jira-task.mjs';
import { createJiraTool } from './jira-tool.mjs';
import { listJira } from './jira-list.mjs';
import { createJiraWrites } from './jira-write.mjs';

const siteIn = (place) => place.split('/')[0];
/** The place in the id of a task of Jira, or null. */
const placeIn = (id) => /^jira:([^#\n]+)#/.exec(id)?.[1] ?? null;

export function createJiraProgram(given, { startProgram, clock, now = () => new Date(), isRunning } = {}) {
  const tool = createJiraTool(given, { startProgram, clock });

  async function answerTo(name, about, more, signal) {
    const { answer, failure, reason } = await tool.ask(about.site, { do: name, ...more }, { signal });
    if (failure) return failure;
    if (reason !== null) return jiraNotRead(reason === 'timeout' ? 'no-network' : reason === 'too-much' ? 'too-large' : 'stopped');
    return readingFrom(name, answer, about);
  }
  /** One question about a place, as a `Read`. What came of it is remembered for the pages of the connection (jira-seen.mjs). */
  async function ask(name, about, more = {}, signal = undefined) {
    const remember = given.jiraSeen?.asking(name, about);
    const answer = await answerTo(name, about, more, signal);
    remember?.(answer);
    return answer;
  }
  const inPlace = (name) => (place, signal) => ask(name, { site: siteIn(place), place }, { place }, signal);
  const ofTask = (name) => (id) => { const place = placeIn(id); return place ? ask(name, { site: siteIn(place), place }, { id }) : jiraNotRead('not-found-or-no-right'); };

  /** Only the project that the file of the open project names; all that the account sees when it names a site alone. */
  async function places() {
    const said = jiraIn(await given.delivery.text(given.project.folder()));
    if (said.state !== 'found') return jiraNotRead('unexpected-answer', 'bad-site');
    const answer = await ask('places', said);
    if (answer.state === 'not-read') return answer;
    const all = answer.value.filter(({ id }) => said.project === null || id === `${said.site}/${said.project}`).map((one) => ({ ...one, kind: 'jira-project' }));
    return all.length === 0 && said.project !== null ? jiraNotRead('not-found-or-no-right') : { ...answer, value: all };
  }

  const reading = {
    id: 'jira',
    places,
    abilities: inPlace('abilities'),
    types: inPlace('types'),
    read: ofTask('read'),
    transitions: ofTask('transitions'),
    list: (place, filter, onPage, stop) => listJira((page) => ask('list', { site: siteIn(place), place }, { place, pages: 1, ...page }, stop), filter, onPage, { now, stop }),
  };
  return Object.freeze({ ...reading, writes: createJiraWrites({ tool, reading, isRunning }) });
}
