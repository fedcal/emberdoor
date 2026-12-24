/**
 * What the command line says of the delivery file: `delivery check --json`, whose form is documented with the plugin.
 *
 *   { verdict: 'ready' | 'findings' | 'not-checked', reason, count }
 *
 * The exit code alone says nothing: a plugin that does not have this command yet ends with 1, as one with findings does.
 * So only a report in the known form, which agrees with its own exit code, is a result. Everything else is "not checked".
 */
import { FIRST_GOOD } from './emberdoor-version.mjs';

const VERDICT = { 0: 'ready', 1: 'findings', 2: 'could-not-measure' };
export const notChecked = (reason) => ({ verdict: 'not-checked', reason, count: 0 });

export function parseCheck({ stdout, code }) {
  let report;
  try { report = JSON.parse(stdout); } catch { return notChecked('no-check'); }
  const known = report?.command === 'check' && report.format === 1 && report.verdict === VERDICT[code];
  if (!known) return notChecked('no-check');
  if (report.verdict === 'could-not-measure') return notChecked('could-not-measure');
  if (!Array.isArray(report.problems) || !Array.isArray(report.capabilities)) return notChecked('no-check');
  return { verdict: report.verdict, reason: null, count: report.problems.length + report.capabilities.filter((one) => one?.finding === true).length };
}

/** The sentence for a result, as `[key, values]`. Why a check did not start is worded once, for all the checks. */
export function checkSummary({ verdict, reason, count }) {
  if (verdict !== 'not-checked') return [`form.check.${verdict}`, { count }];
  return ['no-check', 'no-file', 'could-not-measure'].includes(reason) ? [`form.check.${reason}`, {}] : [`doctor.not-run.${reason}`, { version: FIRST_GOOD }];
}
