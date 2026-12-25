/**
 * The analysis of a task and the answers to it, as neutral facts, on top of the history of fixtures/history.mjs.
 * Times are minutes after 08:00 of 2026-12-01, and the item is ready and assigned at minute 5.
 *
 *   RULES                       the rules of a group of two, as lib/group-rules.mjs gives them
 *   withRules(tenant, rules)    the delivery file as the engine judges with it
 *   analysed(edit)              a task whose analysis was drafted at 2, ready at 4 and approved at 7
 */
import { createHash } from 'node:crypto';
import { at, person, taskFacts } from './history.mjs';

export const digest = (text) => `sha256:${createHash('sha256').update(text).digest('hex')}`;
export const [AUTHOR, APPROVER] = [person('2001'), person('2002')];
export const RULES = { state: 'read', members: [AUTHOR], approvers: [APPROVER] };
export const withRules = (tenant, taskRules = RULES) => ({ ...tenant, taskRules });

export const version = (n, minute, more = {}) => ({ version: n, document: digest(`v${n}`), ready: true, authors: [AUTHOR], at: at(minute), ref: `analysis/ORD-142/${n}`, ...more });
export const text = (name, minute) => ({ digest: digest(name), at: at(minute), ref: 'item/ORD-142' });
export const answer = (number, minute, more = {}) => ({
  number, answer: 'yes', version: 2, document: digest('v2'), task: digest('text'), ownWork: false, by: APPROVER, at: at(minute), ref: `approval/ORD-142/${number}`, ...more,
});
export const analysisBranch = { at: at(1), ref: 'branch/analysis/ORD-142', analysis: true };

export const analysed = (edit) => taskFacts((f) => {
  f.branches.unshift({ ...analysisBranch });
  f.analyses = [version(1, 2, { ready: false }), version(2, 4)];
  f.texts = [text('text', 0)];
  f.approvals = [answer(1, 7)];
  edit?.(f);
});
