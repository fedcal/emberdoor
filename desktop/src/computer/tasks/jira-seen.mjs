/**
 * What Jira last said to this app, for each site, whichever part asked: the pages of the connection say it without asking again. It is
 * kept in memory. Only the time of the last answer is written, so that it can be said after the app was opened again.
 */
import { plain } from '../../core/plain.mjs';

export const ANSWERED = 'jira-answered';
/** A list is many answers: the time is written again only after this long. */
const AGAIN_MS = 60_000;
/** Failures that say something of the key or of the project, whoever asked. The others count only for a check of the connection. */
const OF_THE_KEY = ['key-not-found', 'key-refused'];

/** When each site last answered, on the disk: all that is left of an answer once the app is closed. */
function createTimes(dataStore) {
  const written = new Map();
  let turn = Promise.resolve();
  const after = (act) => { const mine = turn.then(act); turn = mine.catch(() => {}); return mine; };
  return {
    keep(site, at) {
      if (Date.parse(at) - (written.get(site) ?? 0) < AGAIN_MS) return;
      written.set(site, Date.parse(at));
      // Only a time is lost when it cannot be written, and what was read from Jira must not be lost with it.
      after(() => dataStore.write(ANSWERED, site, { format: 1, id: site, value: { at } })).catch(() => {});
    },
    async read(site) {
      await turn;
      const content = (await dataStore.read(ANSWERED, site)).content;
      const at = content?.format === 1 ? content.value?.at : null;
      return typeof at === 'string' && !Number.isNaN(Date.parse(at)) ? at : null;
    },
    remove(site) { written.delete(site); return after(() => dataStore.remove(ANSWERED, site)); },
  };
}

export function createJiraSeen({ dataStore }, { now = () => new Date() } = {}) {
  const times = createTimes(dataStore);
  const last = new Map();
  /** Another number for each email and key of a site: an answer to the one before may come late, and is about nobody now. */
  const turns = new Map();
  const turnOf = (site) => turns.get(site) ?? 0;

  function note(name, { site, place }, answer) {
    const at = answer.at ?? now().toISOString();
    if (answer.state !== 'not-read') {
      times.keep(site, at);
      if (name === 'abilities') last.set(site, { state: 'answered', place, at, name: plain(answer.value.name), can: answer.value.can });
      // Another reading that goes well ends a trouble, and does not say whose account it is.
      else if (last.get(site)?.state !== 'answered') last.set(site, { state: 'asked', at });
      return;
    }
    if (answer.name) times.keep(site, at);
    if (answer.reason === 'stopped' || (name !== 'abilities' && !OF_THE_KEY.includes(answer.detail))) return;
    last.set(site, { state: 'not-read', place, at, reason: answer.reason, detail: answer.detail ?? null, name: answer.name ? plain(answer.name) : null });
  }

  return Object.freeze({
    /** Before a question: `name` is what is asked. What it gives back takes the `Read` that the app has made of the answer. */
    asking(name, about) {
      const mine = turnOf(about.site);
      return (answer) => { if (turnOf(about.site) === mine) note(name, about, answer); };
    },
    /** `{ last, answeredAt }`, each one null when nothing is known. */
    async of(site) {
      const answeredAt = await times.read(site);
      return { last: last.get(site) ?? null, answeredAt };
    },
    /** Another email or key: what was said to the one before is about nobody now. */
    async clear(site) {
      turns.set(site, turnOf(site) + 1);
      last.delete(site);
      await times.remove(site);
    },
  });
}
