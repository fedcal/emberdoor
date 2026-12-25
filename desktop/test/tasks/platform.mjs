/**
 * A platform in memory, with the reading half of interface 2 (`TaskPlatform`). It answers at once and rightly unless a test
 * asks for something else:
 *
 *   refuse   { read: 'no-network' }: a call that always answers that it could not, with that reason
 *   late     no answer leaves until `answerNow()`
 *   twice    each page of a list is announced twice
 *   outside  ids of tasks that the choice `recent` does not take: an import still receives them
 *
 * `onPage` of a list is called after each page and waited for, with `{ tasks, read, entries, from }`: the tasks of that page,
 * how many this reading has so far, what each thing received is (`{ key, kind, task }`), and where that page begins, which
 * `filter.from` takes to go on from there. When it fails the reading stops, and `list` rejects. `filter.known` and
 * `filter.since` are taken and written down in `asked`; here nothing is old enough for them to change the answer.
 *
 * `change(id, fields)` is what somebody else does between two readings. `asked` has every call, in order.
 */
import { CHANGE_KINDS, notRead, notShown, partial, readOk } from '../../src/core/tasks/platform.mjs';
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

export function createStandInPlatform({ id = 'github', tasks = [], account = { provider: id, accountId: '583231' }, can = {}, refuse = {}, outside = [], late = false, twice = false } = {}) {
  for (const reason of Object.values(refuse)) notRead(reason);
  let known = new Map(tasks.map((task) => [task.id, structuredClone(task)]));
  const gone = new Set();
  const asked = [];
  const waiting = [];
  const answer = async (name, given, act) => {
    asked.push([name, ...given]);
    if (late) await new Promise((resolve) => { waiting.push(resolve); });
    return refuse[name] ? notRead(refuse[name]) : structuredClone(await act());
  };
  const inPlace = (place) => [...known.values()].filter(({ source }) => source.place === place);
  const isChosen = (task, much) => much === 'all' || !outside.includes(task.id);
  async function pagesOf(place, { much = 'recent', from = null }, onPage, stop) {
    const all = inPlace(place);
    const first = from?.offset ?? 0;
    const restOf = (received, next) => ({ received: received.length, duplicates: 0, drafts: 0, leftOut: 0, outside: received.filter((task) => !isChosen(task, much)).length, unseen: 0, next, until: null });
    for (let offset = first; ; offset += PAGE) {
      const page = all.slice(offset, offset + PAGE);
      const received = all.slice(first, offset + PAGE);
      const chosen = (some) => some.filter((task) => isChosen(task, much));
      const entries = page.map((task) => ({ key: task.key, kind: isChosen(task, much) ? 'task' : 'outside', task }));
      for (let times = twice ? 2 : 1; times > 0; times -= 1) await onPage(structuredClone({ tasks: chosen(page), read: chosen(received).length, entries, from: { offset } }));
      if (stop.aborted) return { ...partial(chosen(received), AT, 'stopped'), rest: restOf(received, { offset }) };
      if (offset + PAGE >= all.length) return { ...readOk(chosen(received), AT), rest: restOf(received, null) };
    }
  }
  const countOf = (place, much) => inPlace(place).filter((task) => isChosen(task, much)).length;
  return Object.freeze({
    id,
    abilities: (place) => answer('abilities', [place], () => readOk({ account, can: { ...Object.fromEntries(CHANGE_KINDS.map((kind) => [kind, true])), ...can } }, AT)),
    places: () => answer('places', [], () => readOk([...new Set([...known.values()].map(({ source }) => source.place))].map((place) => ({ id: place, name: place, kind: id === 'jira' ? 'jira-project' : 'issues' })), AT)),
    async count(place) {
      const { recent = null, all = null } = await answer('count', [place], () => ({ recent: countOf(place, 'recent'), all: countOf(place, 'all') }));
      return { recent, all };
    },
    list: (place, filter, onPage, stop) => answer('list', [place, filter], () => pagesOf(place, filter, onPage, stop)),
    read: (task) => answer('read', [task], () => (known.has(task) && !gone.has(task) ? readOk(known.get(task), AT) : notShown())),
    asked,
    /** Lets go of everything that waits. */
    answerNow: () => { for (const go of waiting.splice(0)) go(); },
    /** The task is no longer shown, and `find` brings it back. */
    lose(task) { gone.add(task); },
    find(task) { gone.delete(task); },
    change(task, fields) { const before = known.get(task); known = new Map([...known, [task, { ...before, fields: { ...before.fields, ...fields } }]]); },
  });
}
