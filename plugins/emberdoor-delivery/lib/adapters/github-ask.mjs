/**
 * The questions of the parts that fill the record: each one is asked once in a run by a part, and answered whole or not at all.
 * Node standard library only. Only reads: every operation that is named with it has the tier `read`.
 *
 *   createAsk({ repository, client }) -> { one, list }
 *   one(operation, path, { absent })          the answer. Without it: Unknown, or null when `absent` allows that it is not there
 *   list(operation, path, what, { pages, pick, until })   every entry, page after page. More than `pages`: Unknown, because a list that was
 *                                             cut says nothing of what is behind the cut. `until(entries)` says that the rest is not needed
 *   unknown(code, values)                     throws Unknown, whose `reason` is a message of lib/messages.mjs
 *   answered(read)                            the same reader, with `could-not-measure` in place of what it throws
 *   itemsAreHere(tenant)                      Unknown unless the items of the project are the issues of this repository
 *   questionsOf(ask) -> { issue, events }     the two that more than one part has: an item, and what happened to it
 */
import { loadPlatforms } from '../data.mjs';
import { say } from '../messages.mjs';
import { isObject } from './github-facts.mjs';

const SIZE = 100; // the most that the platform gives in one page
const platform = 'GitHub';

export class Unknown extends Error {
  constructor(reason) { super(reason.text); this.reason = reason; }
}
export const unknown = (code, values = {}) => { throw new Unknown(say(code, { platform, ...values })); };

export const answered = (read) => async (...args) => {
  try { return await read(...args); } catch (error) {
    if (error instanceof Unknown) return { status: 'could-not-measure', reason: error.reason };
    throw error;
  }
};

/** A number of another place is another item. */
export function itemsAreHere({ tracker, forge }) {
  const { provider = 'github', project = null } = tracker ?? {};
  if (provider !== 'github') unknown('items-on-another-platform', { tracker: loadPlatforms().tracker[provider]?.name ?? provider });
  if (project !== null && project.toLowerCase() !== forge.repository.toLowerCase()) unknown('items-in-another-repository');
}

export const questionsOf = (ask) => ({
  /** Null when there is none. The platform gives a change under the number of an issue as well. */
  async issue(key) {
    const given = /^[1-9]\d{0,8}$/.test(key) ? await ask.one('task.read', `/issues/${key}`, { absent: true }) : null;
    return given && given.pull_request === undefined ? given : null;
  },
  events: (key) => ask.list('task.read', `/issues/${key}/timeline`, `events of item ${key}`, { pages: 5 }),
});

export function createAsk({ repository, client }) {
  const base = `/repos/${repository.split('/').map(encodeURIComponent).join('/')}`;
  const kept = new Map();

  async function one(operation, path, { absent = false } = {}) {
    if (!kept.has(path)) kept.set(path, client.request(operation, `${base}${path}`));
    const r = await kept.get(path);
    // An answer with nothing in it says nothing, also where "not there" would be an answer.
    if (r.status === 'ok') return r.data ?? unknown('answer-shape');
    if (r.status === 'not-found') return absent ? null : unknown('part-not-found');
    throw new Unknown(r.reason);
  }

  async function list(operation, path, what, { pages = 3, pick = (d) => d, until = () => false } = {}) {
    let all = [];
    for (let n = 1; n <= pages; n += 1) {
      const data = await one(operation, `${path}${path.includes('?') ? '&' : '?'}per_page=${SIZE}&page=${n}`);
      const got = isObject(data) || Array.isArray(data) ? pick(data) : null;
      if (!Array.isArray(got)) unknown('answer-shape');
      all = [...all, ...got];
      // A list that moved between two pages shows one entry twice, and hides another: the count would still agree.
      const ids = all.map((x) => x?.id).filter((id) => Number.isSafeInteger(id));
      if (new Set(ids).size !== ids.length) unknown('facts-not-whole', { what });
      if (got.length < SIZE || until(all)) return all;
    }
    return unknown('facts-not-whole', { what });
  }

  /** The bytes of an archive, or null when nobody can read it now. */
  async function bytes(operation, path) {
    const r = await client.download(operation, `${base}${path}`);
    return r.status === 'ok' ? r.data : null;
  }

  return { one, list, bytes };
}
