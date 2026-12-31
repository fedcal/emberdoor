/** The same as jira.mjs, for the tracker of test/fixtures/platform.mjs, which already speaks in neutral states. */
import { adapterFor } from '../platform.mjs';
import { at, person, taskFacts } from '../history.mjs';

export const TRACKER = { provider: 'jira', site: 'https://example.atlassian.net', project: 'ORD', credentials: { token: 'JIRA_READ_TOKEN' } };
export const STATES = { ready: 'ready', moved: 'Waiting for review' };
export const MISSING = 'ORD-99999999';
export function MODULE(url) {
  const table = adapterFor(url);
  // Its answers are kept by the code platform's part, which has the client.
  return { ...table.tracker.jira, create: (given) => { table.forge.github.create(given); return table.tracker.jira.create(given); } };
}

const who = person('557058:aa', 'jira');
const moved = (stateMap) => ({ state: stateMap[STATES.moved] ?? 'unmapped', ...(stateMap[STATES.moved] ? {} : { native: STATES.moved }), assignee: who, at: at(15), ref: 'item/ORD-142' });
export function answers(moment, { limited, hang, broken, half, stateMap = {} } = {}) {
  const facts = taskFacts((f) => { if (moment === 'after') f.items.push(moved(stateMap)); });
  return (key) => {
    if (limited) return { status: 429, headers: { 'retry-after': '1', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1767229261' }, json: {} };
    if (hang) return { hang: true };
    if (!key.startsWith('GET /tasks/ORD-142')) return { status: 404, json: {} };
    if (broken) return { json: { ...facts, items: 'Open' } };
    return half ? { text: '{"id": "ORD-142", ' } : { json: facts };
  };
}
