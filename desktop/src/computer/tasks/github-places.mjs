/**
 * Where a new task can go on GitHub: the types that its repository has switched on, the boards (Projects) with their states, those
 * of the repository before the others of its owner, and who can have the task. It only asks, with the person's own `gh`; the questions are on the list of core/tasks/github-write-paths.mjs.
 *
 * Each of the three says by itself that it could not be read: a task can be made without a type, without a board and for nobody.
 */
import { pathsIn, PER_PAGE, QUERIES } from '../../core/tasks/github-write-paths.mjs';
import { createGithubCalls } from './github-calls.mjs';
import { kindsIn, mayPush } from './github-plan.mjs';
import { isSamePlace } from './github-things.mjs';
import { ownWriter } from './program.mjs';

const no = (reason, detail) => ({ state: 'no', reason, ...(detail ? { detail } : {}) });
const notRead = ({ reason }) => ({ state: 'not-read', reason });

/** `not-allowed`: GitHub drops the type of an issue made by somebody who may not push. */
async function kindsOf(at) {
  if (!mayPush(at)) return { state: 'not-allowed' };
  const found = await kindsIn(at);
  if (!found.ok) return notRead(found);
  return found.names.length > 0 ? { state: 'read', names: found.names } : { state: 'none' };
}

const isBoard = (one) => typeof one?.id === 'string' && typeof one.title === 'string' && typeof one.closed === 'boolean';
const boardOf = ({ id, title, viewerCanUpdate, field }, isOwn) => ({ id, title, statuses: (field?.options ?? []).map(({ name }) => name), can: viewerCanUpdate === true, isOwn });
/** `{ nodes, isWhole }`, or null for what is no list. */
function seenIn({ projectsV2 } = {}) {
  const { nodes, totalCount } = Object(projectsV2);
  if (!Array.isArray(nodes)) return null;
  const seen = nodes.filter(isBoard);
  return { nodes: seen, isWhole: totalCount === seen.length };
}

/** `isOwn` says that the board is linked to this repository. `isWhole` is false when there are more boards than were asked for. */
async function boardsOf(at) {
  const answer = await at.calls.ask(QUERIES.boards, at.repository.node_id);
  if (!answer.ok) return notRead(answer);
  const [own, others] = [seenIn(answer.body), seenIn(answer.body.owner ?? {})];
  if (!own || !others) return notRead(at.calls.odd);
  const isOwn = ({ id }) => own.nodes.some((one) => one.id === id);
  const all = [...own.nodes.map((one) => [one, true]), ...others.nodes.filter((one) => !isOwn(one)).map((one) => [one, false])];
  return { state: 'read', all: all.filter(([{ closed }]) => !closed).map(([one, isItsOwn]) => boardOf(one, isItsOwn)), isWhole: own.isWhole && others.isWhole };
}

const isPerson = (one) => Number.isSafeInteger(one?.id) && typeof one.login === 'string';
/** Who can have a task here, by account. `not-allowed` as for the type; `isWhole` is false when there may be more than one page. */
async function peopleOf(at) {
  if (!mayPush(at)) return { state: 'not-allowed' };
  const answer = await at.calls.get(at.paths.people);
  if (!answer.ok) return notRead(answer);
  if (!Array.isArray(answer.body) || !answer.body.every(isPerson)) return notRead(at.calls.odd);
  if (answer.body.length === 0) return { state: 'none' };
  return { state: 'read', all: answer.body.map(({ id, login }) => ({ id: String(id), name: login })), isWhole: answer.body.length < PER_PAGE };
}

/** `startProgram` and `now` are for the tests. */
export function createGithubPlaces(given, { startProgram, now = () => new Date() } = {}) {
  const gh = ownWriter('gh', given, startProgram);
  return Object.freeze({
    async read(place) {
      const calls = createGithubCalls({ gh, now });
      const paths = pathsIn(place);
      const answer = await calls.get(paths.repository);
      if (!answer.ok) return no(answer.reason, answer.detail);
      const { body: repository } = answer;
      if (!isSamePlace(repository?.full_name, place)) return no('changed', 'moved');
      if (repository.archived === true) return no('not-allowed', 'archived');
      if (repository.has_issues !== true) return no('not-allowed', 'no-issues');
      const at = { calls, paths, repository };
      return { state: 'ok', place, kinds: await kindsOf(at), boards: await boardsOf(at), people: await peopleOf(at) };
    },
  });
}
