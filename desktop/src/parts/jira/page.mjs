/** What the two pages of this part have in common: the name of their texts, and which of the drawn states is shown. */
import { cardOf, isLinked } from '../../core/tasks/jira-link.mjs';

export const textOf = (key) => `jira.${key}`;
/** The commands that a button of these pages waits for. */
export const STARTS = Object.freeze({ check: 'jira.check', save: 'jira.save' });

/** What `jira.read` answered, with how the card of the connections looks. */
export const aboutOf = (said) => ({ said, card: cardOf(said) });
/** The state of a check that failed, for the page with the form; null when there is nothing to say above it. */
export const shownOf = (said) => cardOf(said).why ?? null;
export const viewOf = (said) => (isLinked(said) ? 'linked' : 'connect');

/** The words at the top: they follow what is shown below them. */
export function headingOf({ jiraLink }) {
  if (jiraLink?.view === 'gone') return { title: ['jira.linked.title'], lead: ['jira.gone.lead'] };
  if (jiraLink?.view === 'linked') return { title: ['jira.linked.title'], lead: ['jira.linked.lead', { site: jiraLink.said.site, project: jiraLink.said.project }] };
  return { title: ['jira.title'], lead: ['jira.never'] };
}
