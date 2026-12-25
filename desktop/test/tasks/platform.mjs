/**
 * A platform in memory, with the reading half of interface 2 (`TaskPlatform`). It answers at once and rightly unless a test
 * asks for something else:
 *
 *   refuse   { read: 'no-network' }: a call that always answers that it could not, with that reason
 *   late     no answer leaves until `answerNow()`
 *   twice    each page of a list is announced twice
 *
 * `onPage` of a list gets `{ tasks, read }`, the tasks of that page and how many were read so far, and is waited for. When it
 * fails the reading stops, and `list` rejects.
 *
 * `change(id, fields)` is what somebody else does between two readings. `asked` has every call, in order.
 */
import { CHANGE_KINDS, notRead, partial, readOk } from '../../src/core/tasks/platform.mjs';
import { idOf } from '../../src/core/tasks/task.mjs';

const PAGE = 2;
const AT = '2026-12-25T08:00:00Z';
const PLACE = 'example/orders';

/** A whole record of interface 1.1, out of what a test wants to say. */
export function taskFrom({ sourceId = '70', provider = 'github', place = PLACE, title = 'Export the bookings of a month', text = '', state = 'Todo', assignees = [], names, ...more } = {}) {
  const source = { provider, place, sourceId, projectItem: null, url: `https://example.com/${place}/${sourceId}` };
  const fields = { title: { read: title }, text: { read: text }, state: { read: state }, assignees: { read: assignees }, ...Object.fromEntries(Object.entries(more).map(([name, read]) => [name, { read }])) };
  return { id: idOf(source), key: sourceId, source, fields, ...(names && { names }), comments: [], unread: [], readAt: AT };
}

export function createStandInPlatform({ id = 'github', tasks = [], account = { provider: id, accountId: '583231' }, can = {}, refuse = {}, late = false, twice = false } = {}) {
  for (const reason of Object.values(refuse)) notRead(reason);
  let known = new Map(tasks.map((task) => [task.id, structuredClone(task)]));
  const asked = [];
  const waiting = [];
  const answer = async (name, given, act) => {
    asked.push([name, ...given]);
    if (late) await new Promise((resolve) => { waiting.push(resolve); });
    return refuse[name] ? notRead(refuse[name]) : structuredClone(await act());
  };
  const inPlace = (place) => [...known.values()].filter(({ source }) => source.place === place);
  async function pagesOf(place, onPage, stop) {
    const all = inPlace(place);
    for (let end = PAGE; ; end += PAGE) {
      const read = all.slice(0, end);
      for (let times = twice ? 2 : 1; times > 0; times -= 1) await onPage({ tasks: structuredClone(all.slice(end - PAGE, end)), read: read.length });
      if (stop.aborted) return partial(read, AT, 'stopped');
      if (end >= all.length) return readOk(read, AT);
    }
  }
  return Object.freeze({
    id,
    abilities: (place) => answer('abilities', [place], () => readOk({ account, can: { ...Object.fromEntries(CHANGE_KINDS.map((kind) => [kind, true])), ...can } }, AT)),
    places: () => answer('places', [], () => readOk([...new Set([...known.values()].map(({ source }) => source.place))].map((place) => ({ id: place, name: place })), AT)),
    list: (place, filter, onPage, stop) => answer('list', [place, filter], () => pagesOf(place, onPage, stop)),
    read: (task) => answer('read', [task], () => (known.has(task) ? readOk(known.get(task), AT) : notRead('not-found-or-no-right'))),
    asked,
    /** Lets go of everything that waits. */
    answerNow: () => { for (const go of waiting.splice(0)) go(); },
    change(task, fields) { const before = known.get(task); known = new Map([...known, [task, { ...before, fields: { ...before.fields, ...fields } }]]); },
  });
}
