/**
 * The items of a project whose tracker is GitHub Issues, for the record: the part `tracker` of lib/platform-parts.mjs.
 * Node standard library only. It only reads, and its client can do nothing else.
 *
 *   create({ tenant, client }) -> { readItems }
 *
 * The history of an item comes from its events. When they do not lead to where the item is now, one is missing or of a kind that this
 * version does not know, and then nothing is said of it: the present state alone does not say since when.
 */
import { issueOf, itemHistory } from './github-facts.mjs';
import { answered, createAsk, itemsAreHere, questionsOf, unknown } from './github-ask.mjs';

export { BASE_URL, PUBLIC_HOST, headers, isCredential } from './github.mjs';
export const READ_ONLY = true;

export function create({ tenant, client }) {
  const ask = createAsk({ repository: tenant.forge.repository, client });
  const { issue: issueWith, events: eventsOf } = questionsOf(ask);
  return {
    readItems: answered(async (key) => {
      itemsAreHere(tenant);
      const given = await issueWith(key);
      if (!given) return { status: 'not-found' };
      const issue = issueOf(given) ?? unknown('answer-shape');
      const items = itemHistory(issue, await eventsOf(key), tenant.tracker?.stateMap ?? {}) ?? unknown('events-do-not-lead', { item: key });
      return { status: 'ok', id: issue.key, project: tenant.tracker?.project ?? null, items };
    }),
  };
}
