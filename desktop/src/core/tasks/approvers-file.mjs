/**
 * The two lists of tasks.json that screens E-46 and E-47 write: who is in the group and who approves an analysis. Accounts of
 * GitHub by their number, never a name. Pure. In a file that is there nothing else is touched, and an account of another
 * platform stays where it is.
 */
import { readText, setAt, valueOf } from '../json-text.mjs';
import { SHAPES } from './rules.mjs';

const github = (accountId) => ({ provider: 'github', accountId });
const isGithub = (one) => one?.provider === 'github' && typeof one.accountId === 'string';
const idsOf = (list) => list.filter(isGithub).map(({ accountId }) => accountId);

/** Whether an account of this platform is one of those that the two lists here are made of. */
export const isListedPlatform = (provider) => provider === 'github';
/** The two lists as they are written; null when the text has none. */
function listsIn(text) {
  let file;
  try { file = valueOf(readText(text).root); } catch { return null; }
  const [members, approvers] = [file?.members, file?.approvers?.analysis];
  return file?.schema === SHAPES['task-rules.v1'].properties.schema.const && Array.isArray(members) && Array.isArray(approvers) ? { members, approvers } : null;
}

const countOf = (accounts) => new Set(accounts.filter((one) => !isGithub(one)).map((one) => `${one?.provider}:${one?.accountId}`)).size;

/**
 * `{ members, approvers, others, otherApprovers }`, the last two being how many accounts are of another platform, in the
 * whole file and among who approves; null when the text has no such lists.
 */
export function approversIn(text) {
  const lists = listsIn(text);
  if (!lists) return null;
  const { members, approvers } = lists;
  return { members: idsOf(members), approvers: idsOf(approvers), others: countOf([...members, ...approvers]), otherApprovers: countOf(approvers) };
}

const keysOf = (accounts) => JSON.stringify([...new Set(accounts.map((one) => `${one?.provider}:${one?.accountId}`))].sort());

/**
 * What the file of the main branch says of the people, beside that of the folder: `same`, `other`, or `damaged` when it has
 * no such lists. The order of the people and the other rules make no difference here.
 */
export function comparedWith(text, onMain) {
  const [here, there] = [listsIn(text), listsIn(onMain)];
  if (!there) return 'damaged';
  return here && ['members', 'approvers'].every((list) => keysOf(here[list]) === keysOf(there[list])) ? 'same' : 'other';
}

/** Whether that is something to tell the person about, over the difference and in the question of the system. */
export const isToTell = (says) => ['other', 'damaged'].includes(says);

/** What was there and is still chosen keeps its place; what is new comes after. */
function merged(before, chosen) {
  const staying = before.filter((one) => !isGithub(one) || chosen.includes(one.accountId));
  const there = idsOf(staying);
  return [...staying, ...chosen.filter((id) => !there.includes(id)).map(github)];
}

const isSame = (one, other) => JSON.stringify(one) === JSON.stringify(other);

/** The new text. `before` is null for a file that is not there, else one that `approversIn` can read. */
export function nextApproversText(before, { members, approvers }) {
  if (before === null) return `${JSON.stringify({ schema: 'task-rules.v1', members: members.map(github), approvers: { analysis: approvers.map(github) } }, null, 2)}\n`;
  const file = valueOf(readText(before).root);
  return [[['members'], file.members, members], [['approvers', 'analysis'], file.approvers.analysis, approvers]].reduce((text, [path, was, chosen]) => {
    const next = merged(was, chosen);
    return isSame(was, next) ? text : setAt(text, path, next);
  }, before);
}
