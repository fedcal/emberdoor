/**
 * Rules a contract carries beyond its schema, by contract id. The validator implements a subset
 * of JSON Schema with no conditionals (lib/emberdoor.mjs), so a rule that ties two fields together
 * lives in code and every entry point that validates a document applies it: `emberdoor validate`,
 * the `contract_validate` MCP tool and the validate-contract hook.
 */
import { receiptProblems } from './receipt.mjs';

const RULES = { 'receipt.v1': receiptProblems };

/** Problems the schema cannot express for `schemaId`; [] for a contract with no such rules. */
export function contractProblems(schemaId, data) {
  const rule = RULES[schemaId];
  return rule ? rule(data) : [];
}
