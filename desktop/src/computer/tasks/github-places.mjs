/**
 * Where a new task can go on GitHub: the types that its repository has switched on, and the boards (Projects) of its owner with
 * their states. It only asks, with the person's own `gh`; the questions are on the list of core/tasks/github-write-paths.mjs.
 *
 * Each of the two says by itself that it could not be read: a task can be made without a type and without a board.
 */
import { pathsIn, QUERIES } from '../../core/tasks/github-write-paths.mjs';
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
const boardOf = ({ id, title, viewerCanUpdate, field }) => ({ id, title, statuses: (field?.options ?? []).map(({ name }) => name), can: viewerCanUpdate === true });

/** `isWhole` is false when the owner has more boards than were asked for. */
async function boardsOf(at) {
  const answer = await at.calls.ask(QUERIES.boards, at.repository.node_id);
  if (!answer.ok) return notRead(answer);
  const { nodes, totalCount } = Object(answer.body.owner?.projectsV2);
  if (!Array.isArray(nodes)) return notRead(at.calls.odd);
  const seen = nodes.filter(isBoard);
  return { state: 'read', all: seen.filter(({ closed }) => !closed).map(boardOf), isWhole: totalCount === seen.length };
}

/** `startProgram` and `now` are for the tests. */
export function createGithubPlaces(given, { startProgram, now = () => new Date() } = {}) {
  const gh = ownWriter('gh', given, startProgram);
  return Object.freeze({
    async read(place) {
      const calls = createGithubCalls({ gh, now });
      const answer = await calls.get(pathsIn(place).repository);
      if (!answer.ok) return no(answer.reason, answer.detail);
      const { body: repository } = answer;
      if (!isSamePlace(repository?.full_name, place)) return no('changed', 'moved');
      if (repository.archived === true) return no('not-allowed', 'archived');
      if (repository.has_issues !== true) return no('not-allowed', 'no-issues');
      const at = { calls, repository };
      return { state: 'ok', place, kinds: await kindsOf(at), boards: await boardsOf(at) };
    },
  });
}
