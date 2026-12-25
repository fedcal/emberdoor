/**
 * The calls of one write on GitHub, made by the person's own `gh` with its own sign-in: the app gives it no key and asks for none.
 * What can be asked and changed is in core/tasks/github-write-paths.mjs, and what an answer means in core/tasks/github-answer.mjs.
 * No text of the platform's errors is kept: a refusal has a reason and a detail from a closed list.
 */
import { readingOf, writingOf } from '../../core/tasks/github-answer.mjs';
import { argumentsToSend } from '../../core/tasks/github-write-paths.mjs';
import { isObject } from '../../core/tasks/write-rules.mjs';
import { argumentsFor } from '../../core/remote-paths.mjs';

/** Less than what the rule for "nothing arrived" allows to one call (SETTLED_MS in core/tasks/write-rules.mjs). */
const CALL_MS = 20_000;
const ODD = Object.freeze({ ok: false, reason: 'unexpected-answer' });

/** `gh` is an ownWriter. `now` is the clock of this computer. */
export function createGithubCalls({ gh, now }) {
  let apart = Infinity;
  async function reading(args, input) {
    const answer = readingOf(await gh.start(args, { timeoutMs: CALL_MS, ...(input === undefined ? {} : { input }) }));
    if (!Number.isNaN(answer.date)) apart = Math.abs(now().getTime() - answer.date);
    return answer;
  }
  return Object.freeze({
    get: (path) => reading(argumentsFor(path)),
    /** A question of GraphQL, which is a POST and changes nothing. Answers with the thing that has this id. */
    async ask(query, id) {
      const answer = await reading(argumentsToSend('POST', 'graphql'), JSON.stringify({ query, variables: { id } }));
      if (!answer.ok) return answer;
      const node = answer.body?.data?.node;
      // An id of something else answers with nothing in it.
      return isObject(node) && Object.keys(node).length > 0 ? { ...answer, body: node } : { ok: false, reason: 'not-found-or-no-right', missing: true };
    },
    send: async (method, path, body, started) => writingOf(await gh.start(argumentsToSend(method, path), { timeoutMs: CALL_MS, input: JSON.stringify(body), started })),
    change: async (query, variables, started) => writingOf(await gh.start(argumentsToSend('POST', 'graphql'), { timeoutMs: CALL_MS, input: JSON.stringify({ query, variables }), started })),
    /** How far this clock and that of the platform were at the last answer, in milliseconds. */
    apart: () => apart,
    odd: ODD,
  });
}
