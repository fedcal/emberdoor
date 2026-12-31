/**
 * Who wrote what is in a release, as the code platform says it (REQ-DELIV-042). Pure functions. Node standard library only.
 *
 *   writersOf(tasks)   -> [{ ref, account }]   `account` is null where nobody knows who wrote a change; sorted, each once
 *   evidenceOfWriters  -> the same as entries of a step: kind `author`, with the status `not-known` in place of the account
 *
 * `tasks` is a Map of an item to its facts, or to null when nobody could read it. Who had the item is another question: lib/decisions.mjs
 * asks both, because either is an author.
 *
 * Git holds what the writers say of themselves, and the platform finds the account by it. So this helps honest people, and is no proof.
 */
export const AUTHOR = 'author';

function writersOfTask([id, task]) {
  const changes = (task?.changes ?? []).filter((c) => !(c.closed && !c.merged));
  if (!changes.length) return [{ ref: `item/${id}`, account: null }];
  return changes.flatMap((c) => (c.authors?.length ? c.authors.map((a) => ({ ref: c.ref, account: a.by ?? null })) : [{ ref: c.ref, account: null }]));
}
const keyOf = ({ ref, account }) => `${ref} ${account ? `${account.provider} ${account.accountId}` : ''}`;

export function writersOf(tasks) {
  const found = new Map([...tasks].flatMap(writersOfTask).map((w) => [keyOf(w), w]));
  return [...found.keys()].sort().map((k) => found.get(k));
}

export const evidenceOfWriters = (writers) => writers.map(({ ref, account }) => [AUTHOR, account ? { ref, by: account } : { ref, status: 'not-known' }]);
