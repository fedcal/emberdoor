/**
 * Who may write in a repository of GitHub, as it answers now, asked with the person's own `gh`. It only asks, and keeps nothing.
 * The questions are on the list of core/tasks/github-write-paths.mjs. Who is asking has to be able to write there too.
 *
 *   read(repository)   { state: 'read', me, all: [{ id, login, name }], isWhole } or { state: 'not-read', reason }
 *
 * A name is only for the eye, and is null when GitHub gives none or when it was not asked for.
 */
import { pathsIn, PER_PAGE } from '../../core/tasks/github-write-paths.mjs';
import { createGithubCalls } from './github-calls.mjs';
import { ownWriter } from './program.mjs';

const PAGES = 5;
/** A name costs one question for each person; after these a person is called by the login. */
const MOST_NAMES = 30;
const ODD = 'unexpected-answer';
const notRead = (reason) => ({ state: 'not-read', reason });
const isId = (id) => Number.isSafeInteger(id) && id > 0;
const isPerson = (one) => isId(one?.id) && typeof one.login === 'string';

async function writersIn(calls, paths) {
  const all = [];
  for (let page = 1; page <= PAGES; page += 1) {
    const answer = await calls.get(paths.writers(page));
    if (!answer.ok) return notRead(answer.reason);
    if (!Array.isArray(answer.body) || !answer.body.every(isPerson)) return notRead(ODD);
    all.push(...answer.body.filter((one) => one.permissions?.push === true));
    if (answer.body.length < PER_PAGE) return { state: 'read', all, isWhole: true };
  }
  return { state: 'read', all, isWhole: false };
}

async function nameOf(calls, paths, id) {
  const { ok, body } = await calls.get(paths.person(id));
  return ok && String(body?.id) === id && typeof body.name === 'string' && body.name !== '' ? body.name : null;
}

/** `startProgram` and `now` are for the tests. */
export function createGithubWriters(given, { startProgram, now = () => new Date() } = {}) {
  const gh = ownWriter('gh', given, startProgram);
  return Object.freeze({
    async read(repository) {
      const calls = createGithubCalls({ gh, now });
      const paths = pathsIn(repository);
      const me = await calls.get(paths.me);
      if (!me.ok) return notRead(me.reason);
      if (!isId(me.body?.id)) return notRead(ODD);
      const found = await writersIn(calls, paths);
      if (found.state !== 'read') return found;
      const all = [];
      for (const { id, login } of found.all) all.push({ id: String(id), login, name: all.length < MOST_NAMES ? await nameOf(calls, paths, String(id)) : null });
      return { state: 'read', me: String(me.body.id), all, isWhole: found.isWhole };
    },
  });
}
