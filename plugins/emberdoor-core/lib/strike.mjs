/**
 * "Scan wide, strike narrow" — the rules a `strike.v1` record must satisfy beyond its schema,
 * and the reader for the one-line `STRIKE:` trailer an agent ends its reply with.
 *
 * The schema validator implements no conditional keyword (no `if`/`then`, `oneOf`,
 * `dependentRequired`; see SUPPORTED_KEYWORDS in emberdoor.mjs), so "a scan needs 3 angles" and
 * "a cross-domain angle needs carriesOver and breaks" cannot live in the schema. They live here,
 * once, and both the hook and the eval harness call this function.
 */

/** Minimum angles and inversion checks a scan must record, by declared effort. */
export function scanBudget(effort) {
  if (effort === 'medium') return { angles: 2, invertChecks: 1, crossDomain: false };
  return { angles: 3, invertChecks: 3, crossDomain: true };
}

/** Every cross-field problem in a strike record; [] when the record is coherent. */
export function strikeProblems(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return ['record must be an object'];
  const problems = [];
  const angles = Array.isArray(record.angles) ? record.angles : [];
  if (record.mode === 'skip') {
    if (record.class !== 'clear') problems.push(`a skip is only allowed for class "clear", not "${record.class}"`);
    if (angles.length) problems.push('a skip record carries no angles');
    return problems;
  }
  if (record.mode !== 'scan') return [`mode must be "skip" or "scan", got ${JSON.stringify(record.mode)}`];
  if (record.class === 'clear') problems.push('a clear task is skipped, not scanned');
  const budget = scanBudget(record.effort);
  if (!record.reframe) problems.push('a scan needs a reframe');
  if (angles.length < budget.angles) problems.push(`a scan needs at least ${budget.angles} angles, got ${angles.length}`);
  angles.forEach((a, i) => {
    if (a?.kind === 'cross-domain' && (!a.carriesOver || !a.breaks)) {
      problems.push(`angles[${i}] is cross-domain without both carriesOver and breaks`);
    }
  });
  if (budget.crossDomain && angles.length && !angles.some((a) => a?.kind === 'cross-domain')) {
    problems.push('a full scan needs one cross-domain angle');
  }
  const variables = new Set(angles.map((a) => String(a?.variable ?? '').trim().toLowerCase()));
  if (angles.length > 1 && variables.size === 1) problems.push('every angle names the same decision variable');
  if (!Number.isInteger(record.chosen) || record.chosen >= angles.length) {
    problems.push('chosen must index one of the angles');
  }
  for (const r of Array.isArray(record.rejected) ? record.rejected : []) {
    if (r?.angle >= angles.length) problems.push(`rejected angle ${r.angle} does not exist`);
    if (r?.angle === record.chosen) problems.push(`angle ${r.angle} is both chosen and rejected`);
  }
  const checks = Array.isArray(record.invertChecks) ? record.invertChecks : [];
  if (checks.length < budget.invertChecks) problems.push(`a scan needs at least ${budget.invertChecks} inversion checks, got ${checks.length}`);
  return problems;
}

const SKIP_LINE = /^STRIKE: skip \(clear\) - (\S.*)$/m;
const SCAN_LINE = /^STRIKE: scan - (\S.*)$/m;

/** The `STRIKE:` trailer of a reply, or null when there is none. */
export function parseStrikeLine(message) {
  const text = String(message ?? '');
  const skip = text.match(SKIP_LINE);
  if (skip) return { mode: 'skip', class: 'clear', why: skip[1].trim() };
  const scan = text.match(SCAN_LINE);
  if (scan) return { mode: 'scan', path: scan[1].trim() };
  return null;
}
