// The claim row that each number, rating, vague quantity and quotation of an outbound text needs.
// What counts as one is in claim-rule.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { figuresIn } from './claim-rule.mjs';
import { defect, isDay, unmeasured } from './report.mjs';

/** Is the finding inside an occurrence of the claim's own words? */
export function covers(text, claim, found) {
  if (typeof claim.text !== 'string' || !claim.text) return false;
  for (let i = text.indexOf(claim.text); i !== -1; i = text.indexOf(claim.text, i + 1)) {
    if (found.at >= i && found.at + found.fragment.length <= i + claim.text.length) return true;
  }
  return false;
}

/** Each claim row needs words, a source that can be opened and the day it was read. */
export function checkClaimRows(report, claims, { dir, root, on }) {
  if (claims !== undefined && !Array.isArray(claims)) return unmeasured(report, 'claims', 'not a list');
  (claims ?? []).forEach((c, i) => {
    const where = `claims[${i}] ${JSON.stringify(c?.text ?? '')}`;
    const source = c?.source ?? {};
    if (!source.url && !source.path) return defect(report, where, 'no source: give source.url or source.path');
    if (source.url && !/^https?:\/\//i.test(source.url)) defect(report, where, 'source.url is not a web address');
    if (source.path && ![dir, root].some((base) => fs.existsSync(path.resolve(base, source.path)))) {
      defect(report, where, `source.path ${source.path} does not exist`);
    }
    if (!isDay(source.checkedOn) || source.checkedOn > on) defect(report, where, 'source.checkedOn is missing, not a day, or in the future');
    return undefined;
  });
  return undefined;
}

export function checkClaims(report, where, text, claims) {
  const rows = Array.isArray(claims) ? claims : [];
  for (const f of figuresIn(text)) {
    if (rows.some((c) => covers(text, c, f))) continue;
    const line = text.slice(0, f.at).split('\n').length;
    defect(report, `${where}:${line}`, `${f.kind} ${JSON.stringify(f.fragment)} has no row in claims`);
  }
}
