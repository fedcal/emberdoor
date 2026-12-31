/**
 * Rules a contract carries beyond its schema, by contract id. The validator implements a subset
 * of JSON Schema with no conditionals (lib/emberdoor.mjs), so a rule that ties two fields together
 * lives in code and every entry point that validates a document applies it: `emberdoor validate`,
 * the `contract_validate` MCP tool and the validate-contract hook. A list artifact has rules of its
 * own (LIST_RULES), applied wherever a list is validated.
 */
import { isCalendarDate, validate } from './emberdoor.mjs';
import { briefProblems } from './brief-rules.mjs';
import { engagementProblems } from './engagement.mjs';
import { evidenceIndexProblems } from './evidence-index.mjs';
import { receiptProblems } from './receipt.mjs';
import { shown, shownJson } from './write-rules.mjs';
import { signalListProblems, signalProblems } from './signals.mjs';
import { workpaperProblems } from './workpaper.mjs';

/** change-impact.v1: a waiver ends on a day that exists, and a department lists a file once. */
function impactProblems(manifest) {
  const problems = [];
  for (const d of Array.isArray(manifest?.departments) ? manifest.departments : []) {
    const seen = new Set();
    for (const a of Array.isArray(d?.artefacts) ? d.artefacts : []) {
      if (seen.has(a?.path)) problems.push(`${shown(d.department)} lists ${shown(a.path)} twice`);
      seen.add(a?.path);
      if (a?.waiver && !isCalendarDate(a.waiver.until)) problems.push(`the waiver of ${shown(a.path)} ends on ${shownJson(a.waiver.until)}, which is not a day (YYYY-MM-DD)`);
    }
  }
  return problems;
}

const RULES = {
  'receipt.v1': receiptProblems, 'signal.v1': signalProblems, 'change-impact.v1': impactProblems,
  'workpaper.v1': workpaperProblems, 'evidence-index.v1': evidenceIndexProblems, 'engagement.v1': (doc) => engagementProblems(doc),
  'brief.v1': briefProblems,
};
const LIST_RULES = { 'signal.v1': signalListProblems };

/** Problems the schema cannot express for `schemaId`; [] for a contract with no such rules. */
export function contractProblems(schemaId, data) {
  const rule = RULES[schemaId];
  return rule ? rule(data) : [];
}

/** Every problem of an artifact, or of a list of them with the index of each item in the pointer. */
export function artifactProblems(schemaId, loaded, payload) {
  const check = (doc) => [...validate(loaded.schema, doc, { schemaDir: loaded.dir }), ...contractProblems(schemaId, doc)];
  if (!Array.isArray(payload)) return check(payload);
  return [
    ...(LIST_RULES[schemaId]?.(payload) ?? []),
    ...payload.flatMap((item, i) => check(item).map((e) => e.replace(/^#/, `#/${i}`))),
  ];
}
