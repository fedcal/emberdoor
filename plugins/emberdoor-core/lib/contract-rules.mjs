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

/** Rules of approval.v1. A kind the contract does not have is the schema's to refuse. */
function approvalProblems(approval) {
  const subject = isObject(approval) && isObject(approval.subject) ? approval.subject : {};
  if (!Object.hasOwn(EXACT, subject.kind)) return [];
  const { kind } = subject;
  const missing = EXACT[kind].filter((f) => !Object.hasOwn(subject, f))
    .map((f) => `#/subject/${f}: an approval of kind "${kind}" names the exact version that was approved`);
  const foreign = Object.entries(EXACT).filter(([other]) => other !== kind).flatMap(([, fields]) => fields).filter((f) => Object.hasOwn(subject, f))
    .map((f) => `#/subject/${f}: does not belong to an approval of kind "${kind}"`);
  const points = kind !== 'trial' && Object.hasOwn(approval, 'points') ? ['#/points: only the answer of a trial has points'] : [];
  return [...missing, ...foreign, ...points];
}

const RULES = { 'receipt.v1': receiptProblems, 'approval.v1': approvalProblems };

/** Problems the schema cannot express for `schemaId`; [] for a contract with no such rules. */
export function contractProblems(schemaId, data) {
  const rule = RULES[schemaId];
  return rule ? rule(data) : [];
}
