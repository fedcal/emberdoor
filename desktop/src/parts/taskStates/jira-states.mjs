/**
 * The states of Jira that this app can know. Its program gives no list of them all, so they are put together from the tasks that
 * are here, from where Jira lets those go now, and from what the file of the project says already. The page says that there may be
 * others: a state that is not listed is not one that does not exist.
 */
import { whyNotRead } from '../../core/tasks/jira-task.mjs';

/** One task is asked for each state, and each question starts a program: more than these are not asked. */
const MOST_ASKED = 6;

/** `held` is `{ state: { count, id } }` of the tasks that are kept. `partly` is why Jira did not say where they can go, or null. */
export async function jiraStates(jira, held, { map = {}, others = {} } = {}) {
  const states = new Set([...Object.keys(held), ...Object.values(map), ...Object.keys(others)]);
  let partly = null;
  for (const { id } of Object.values(held).slice(0, MOST_ASKED)) {
    const answer = await jira.transitions(id);
    if (answer.state !== 'not-read') { for (const { to } of answer.value.offered) states.add(to); continue; }
    partly = whyNotRead(answer);
    // One that is gone says nothing of the others; whatever else stops one stops them all.
    if (answer.reason !== 'not-found-or-no-right') break;
  }
  return { states: [...states].sort((one, other) => one.localeCompare(other)), partly };
}
