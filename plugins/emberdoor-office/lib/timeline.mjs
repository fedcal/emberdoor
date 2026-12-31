/**
 * The events a view has heard so far, and the office they make. The page, the pane and the notifier keep one
 * each and feed it what is new: the three reach the same state because there is no other way to reach one.
 *
 * Hooks run side by side, so a line can arrive after a later one. Such a line is put in its place and the
 * office is made again; the usual case, a line that is the newest, costs one step.
 */
import { apply, emptyOffice } from './office.mjs';

export const emptyTimeline = () => ({ events: [], office: emptyOffice() });

const time = (event) => Date.parse(event.ts);
const inOrder = (events) => [...events].sort((a, b) => time(a) - time(b));

export function feed({ events, office }, added) {
  if (added.length === 0) return { events, office };
  const news = inOrder(added);
  const all = [...events, ...news];
  const late = events.length > 0 && time(news[0]) < time(events[events.length - 1]);
  if (!late) return { events: all, office: news.reduce(apply, office) };
  const sorted = inOrder(all);
  return { events: sorted, office: sorted.reduce(apply, emptyOffice()) };
}

/** The office as it was at a moment of the past: what a replay shows. */
export const until = (events, moment) => events.filter((e) => time(e) <= moment).reduce(apply, emptyOffice());
