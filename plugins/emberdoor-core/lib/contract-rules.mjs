/**
 * Rules a contract carries beyond its schema, by contract id. The validator implements a subset
 * of JSON Schema with no conditionals (lib/emberdoor.mjs), so a rule that ties two fields together
 * lives in code and every entry point that validates a document applies it: `emberdoor validate`,
 * the `contract_validate` MCP tool and the validate-contract hook.
 */
import { receiptProblems } from './receipt.mjs';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** What names the exact version that was approved, by kind of subject. The fields of the other kind do not belong. */
const EXACT = Object.freeze({ analysis: ['document', 'task'], trial: ['commit'] });

const NUMBER = Object.freeze({ ok: (id) => /^[1-9][0-9]*$/.test(id), says: 'is a number, never a login or a name' });
/** What a platform documents about the id of an account. A platform that is not here is not judged. */
const ACCOUNT_IDS = Object.freeze({
  github: NUMBER,
  gitlab: NUMBER,
  jira: Object.freeze({ ok: (id) => id !== 'unknown', says: 'is not "unknown", which Jira answers for a damaged record' }),
});

function accountProblems(account, pointer) {
  if (!isObject(account) || typeof account.accountId !== 'string' || !Object.hasOwn(ACCOUNT_IDS, account.provider)) return [];
  const { ok, says } = ACCOUNT_IDS[account.provider];
  return ok(account.accountId) ? [] : [`${pointer}/accountId: the id of an account of ${account.provider} ${says}`];
}
const listProblems = (accounts, pointer) => (Array.isArray(accounts) ? accounts.flatMap((a, i) => accountProblems(a, `${pointer}/${i}`)) : []);

/** Date.parse moves 30 February to March, so the time has to come back as it was written. Another form is the schema's to refuse. */
function timeProblems(at) {
  if (typeof at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(at)) return [];
  const read = new Date(at);
  const exists = !Number.isNaN(read.getTime()) && read.toISOString() === at.replace('Z', '.000Z');
  return exists ? [] : ['#/at: is not a time that exists'];
}

const taskRulesProblems = (rules) => (isObject(rules)
  ? [...listProblems(rules.members, '#/members'), ...listProblems(rules.approvers?.analysis, '#/approvers/analysis')] : []);

/** What names the version, by kind of subject. A kind the contract does not have is the schema's to refuse. */
function subjectProblems(approval) {
  const subject = isObject(approval.subject) ? approval.subject : {};
  if (!Object.hasOwn(EXACT, subject.kind)) return [];
  const { kind } = subject;
  const missing = EXACT[kind].filter((f) => !Object.hasOwn(subject, f))
    .map((f) => `#/subject/${f}: an approval of kind "${kind}" names the exact version that was approved`);
  const foreign = Object.entries(EXACT).filter(([other]) => other !== kind).flatMap(([, fields]) => fields).filter((f) => Object.hasOwn(subject, f))
    .map((f) => `#/subject/${f}: does not belong to an approval of kind "${kind}"`);
  const points = kind !== 'trial' && Object.hasOwn(approval, 'points') ? ['#/points: only the answer of a trial has points'] : [];
  return [...missing, ...foreign, ...points];
}

const approvalProblems = (approval) => (isObject(approval)
  ? [...subjectProblems(approval), ...accountProblems(approval.by, '#/by'), ...timeProblems(approval.at)] : []);

const RULES = { 'receipt.v1': receiptProblems, 'approval.v1': approvalProblems, 'task-rules.v1': taskRulesProblems };

/** Problems the schema cannot express for `schemaId`; [] for a contract with no such rules. */
export function contractProblems(schemaId, data) {
  const rule = RULES[schemaId];
  return rule ? rule(data) : [];
}
