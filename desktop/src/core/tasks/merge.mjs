/**
 * When a task's work may be merged from the app (screen E-23), and the closed form of that change. Everything here is pure:
 * what the platform said goes in, and a reason to stop comes out. Nothing that is not known counts as fine.
 */
import { carriesKey, isBranch, isSha } from './github-write-paths.mjs';
import { isConfirmed } from './delivery-answer.mjs';
import { stepOf } from './step-of.mjs';
import { hasOnly, isObject } from './write-rules.mjs';

/**
 * The ways that a change may name. The app merges only with a merge commit: it keeps the commit that was looked at in the
 * branch that receives it, which is how the delivery record tells that it arrived. The other two are refused in the plan.
 */
export const METHODS = Object.freeze(['merge', 'squash', 'rebase']);
/** What `mergeable_state` may say for a button that is pressed. Every other word, also one that is new, holds it. */
const CLEAN = ['clean', 'has_hooks'];
const HELD = Object.freeze({ behind: 'behind-base', dirty: 'merge-conflict', blocked: 'rules-not-met', unstable: 'checks-not-known', draft: 'pull-draft' });
const PULL = /^pull\/([1-9]\d{0,14})$/;
const NO_BRANCHES = Object.freeze([]);

export const pullOf = (target) => PULL.exec(typeof target === 'string' ? target : '')?.[1] ?? null;
const isName = (value) => isBranch(value) && value.length <= 200;

export function isMergeChange({ kind, target, with: given }) {
  if (kind !== 'merge' || pullOf(target) === null || !isObject(given) || !hasOnly(given, ['head', 'source', 'base', 'method'])) return false;
  return isSha(given.head) && isName(given.source) && isName(given.base) && METHODS.includes(given.method);
}

/**
 * The branches that a person may merge into, from the delivery file as it is on the main branch: `branches.mergeInto`, with
 * the development branch first. The file can only narrow: the main branch is the one that the platform names, and it is never
 * one of them. `text` is null when there is no file.
 */
export function targetsOf(text, mainBranch) {
  if (text === null) return { state: 'absent', branches: NO_BRANCHES };
  let file = null;
  try { file = JSON.parse(text); } catch { return { state: 'unreadable', branches: NO_BRANCHES }; }
  const { development, mergeInto } = file?.branches ?? {};
  if (mergeInto === undefined) return { state: 'absent', branches: NO_BRANCHES };
  if (!Array.isArray(mergeInto) || !mergeInto.every(isName)) return { state: 'unreadable', branches: NO_BRANCHES };
  const allowed = [...new Set(mergeInto)].filter((name) => name !== mainBranch);
  return { state: 'read', branches: allowed.toSorted((one, other) => Number(other === development) - Number(one === development)) };
}

/** `checks` is what core/remote-facts.mjs `checksOf` gives of one commit. Only all of them passed lets go. */
export function whyNotChecks(checks) {
  if (checks.failed > 0) return 'checks-red';
  if (checks.state === 'none' && checks.running === 0) return 'no-checks';
  return checks.state === 'read' && checks.passed > 0 && checks.running === 0 && checks.unclear === 0 ? null : 'checks-not-known';
}

const no = (reason, detail) => ({ reason, detail });

/**
 * Why the task itself is not to be merged yet, as `{ why, missing }` of its step, or null (interface 1.3). It takes the delivery
 * record, confirmed by GitHub in a reading of now: a card that somebody moved is not a check that passed, and anybody who can
 * push can add a step to the record.
 */
export function whyNotYet(facts) {
  const { step, action, missing, why } = stepOf(facts);
  if (step !== 'ready-to-merge' || action !== 'taskMerge' || missing.length > 0) return { why, missing };
  return isConfirmed(facts) ? null : { why: ['task.why.record-only', {}], missing: ['delivery'] };
}

const isSamePlace = (one, other) => typeof one === 'string' && one.toLowerCase() === String(other).toLowerCase();

/** Whether this is still the pull request of the change: the branches and the commit that were looked at. */
function whyNotPull(pull, { place, with: { head, source, base } }) {
  if (pull.merged === true) return no('already-so');
  if (pull.state !== 'open') return no('changed', 'pull-closed');
  if (pull.draft !== false) return no('not-allowed', 'pull-draft');
  if (!isSamePlace(pull.head?.repo?.full_name, place) || pull.head.ref !== source) return no('changed', 'other-branch');
  if (pull.base?.ref !== base) return no('changed', 'other-branch');
  return pull.head.sha === head ? null : no('changed', 'moved-head');
}

/** Why this merge may not be offered now, as `{ reason, detail }`, or null. */
export function whyNotMerge({ change, task, repository, pull, targets, checks }) {
  const { place, with: { source, base, method } } = change;
  if (!['admin', 'maintain', 'push'].some((name) => repository.permissions?.[name] === true)) return no('no-right', 'needs-push');
  const moved = whyNotPull(pull, { place, with: change.with });
  if (moved) return moved;
  const key = typeof task === 'string' ? task.slice(task.indexOf('#') + 1) : '';
  if (key === '' || !carriesKey(source, task)) return no('not-allowed', 'not-of-the-task');
  if (typeof repository.default_branch !== 'string' || base === repository.default_branch || base === source) return no('not-allowed', 'into-default-branch');
  if (targets.state !== 'read') return no('not-allowed', 'no-merge-list');
  if (!targets.branches.includes(base)) return no('not-allowed', 'not-a-merge-branch');
  if (method !== 'merge' || repository.allow_merge_commit !== true) return no('not-allowed', 'no-merge-way');
  const checked = whyNotChecks(checks);
  if (checked) return no('not-allowed', checked);
  if (pull.mergeable === false) return no('not-allowed', 'merge-conflict');
  if (pull.mergeable !== true) return no('not-allowed', 'not-computed');
  return CLEAN.includes(pull.mergeable_state) ? null : no('not-allowed', HELD[pull.mergeable_state] ?? 'not-computed');
}
