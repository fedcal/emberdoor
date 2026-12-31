#!/usr/bin/env node
/**
 * engagement-rules: are the rules of a security test complete, does the permission say the same, was the work closed as agreed?
 *
 *   node engagement-rules.mjs [--root <dir>] [--engagement <row id>] [--document] [--report] [--json]
 *
 *   --document   print the text the two sides sign, only when every part is written
 *   --report     print the report: each finding with its command, its time and its system, only when all have them
 *
 * EXIT CODES: 0 complete · 1 something is missing or differs, one line each · 2 could not tell.
 * It signs nothing, permits nothing and starts nothing.
 */
import { codeOf, findingLine, options, plain, rootOf } from '../lib/cli.mjs';
import { readRuns, reportText, toFinding, trail } from '../lib/engagement-report.mjs';
import { judgeRules, ruleDocument } from '../lib/engagement-rules.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { auditFile } from '../lib/gate-switch.mjs';
import { GATE_MODULES, loadKernel, readRegister } from '../lib/kernel.mjs';

const USAGE = 'usage: engagement-rules.mjs [--root <dir>] [--engagement <row id>] [--document | --report] [--json]';
const BOUNDARY = 'This compares what was written down. It does not say that the document is legally sufficient, that a signature is genuine or that a finding is true. A draft permits nothing.';

/** The findings of one engagement with their trail, and every reason a report cannot be written. */
function reportOf(rules, permission, { found, kernel, root }) {
  if (!permission) return { unmeasured: [`${rules.id} names no permission that can be read, so nothing can be reported under it`], findings: [] };
  const { runs, unread, error } = readRuns(auditFile(kernel.stateBase(root)));
  if (error || unread) return { unmeasured: [error ?? `${unread} lines of the record of the runs cannot be read, so the report could miss a run`], findings: [] };
  const mine = runs.filter((r) => r.engagementId === permission.id);
  const rows = found.rows.filter((f) => f.engagement === rules.id);
  if (!rows.length && !mine.length) return { unmeasured: [`${rules.id} has no run in the record and no finding: there is nothing to report`], findings: [] };
  const traced = rows.map((row) => ({ row, trail: trail(row, { runs, permission, kernel }) }));
  const findings = traced.filter((t) => t.trail.problem).map(({ row, trail: t }) => ({ id: row.id, rule: 'no-trail', message: t.problem, why: 'A finding in a report cites a command, a time and a system.' }));
  return { unmeasured: [], findings, report: { rules, permission, runs: mine, findings: traced } };
}

export async function run(argv, { now = new Date(), out = console.log, env = process.env } = {}) {
  const args = options(argv, { values: ['root', 'engagement'], flags: ['json', 'document', 'report'], usage: USAGE });
  const root = args.error ? args : rootOf(args);
  const kernel = root.error ? root : await loadKernel({ env, modules: GATE_MODULES });
  const stop = (message) => { out(`could not measure: ${plain(message)}`); return 2; };
  if (kernel.error) return stop(kernel.error);
  const wants = args.document ? 'document' : args.report ? 'report' : null;
  if (args.document && args.report) return stop(`choose one. ${USAGE}`);
  const read = (id) => readRegister(kernel, id, { root: root.dir, now });
  const all = read('engagement-rules');
  const rows = all.rows.filter((r) => (args.engagement === undefined ? r.state !== 'abandoned' : kernel.normal(String(r.id)) === kernel.normal(args.engagement)));
  const ids = new Set(rows.map((r) => r.id));
  const unmeasured = [...all.unmeasured];
  if (!all.unmeasured.length && !rows.length) unmeasured.push(args.engagement === undefined ? 'no rules of engagement are written' : `no rules are named "${args.engagement}"`);
  if (wants && rows.length > 1) return stop(`${rows.length} rows: say which one with --engagement`);

  const linked = rows.some((r) => r.authorisation);
  const permissions = linked ? read('test-authorisations') : { rows: [], findings: [], unmeasured: [] };
  const found = wants === 'report' ? read('test-findings') : { rows: [], findings: [], unmeasured: [] };
  unmeasured.push(...permissions.unmeasured.map((u) => `test-authorisations: ${u}`), ...found.unmeasured.map((u) => `test-findings: ${u}`));
  const permissionOf = (r) => permissions.rows.find((p) => r.authorisation && p.id === r.authorisation) ?? null;
  const used = new Set(rows.map((r) => r.authorisation).filter(Boolean));
  const ours = new Set(found.rows.filter((f) => ids.has(f.engagement)).map((f) => f.id));
  // A permission that has run out or ended is what a finished work looks like: it says nothing against the rules or the report.
  const findings = [
    ...all.findings.filter((f) => f.id === undefined || f.id === null || ids.has(f.id)), ...rows.flatMap((r) => judgeRules(r, { permission: permissionOf(r), kernel })),
    ...permissions.findings.filter((f) => used.has(f.id) && f.rule !== 'authorisation-expired'), ...found.findings.filter((f) => ours.has(f.id)),
  ];
  let report = null;
  if (wants === 'report' && !unmeasured.length && !findings.length) {
    const made = reportOf(rows[0], permissionOf(rows[0]), { found, kernel, root: root.dir });
    unmeasured.push(...made.unmeasured); findings.push(...made.findings); report = made.report ?? null;
  }
  const code = codeOf({ findings, unmeasured });
  if (code === 0 && wants && !args.json) { out(wants === 'document' ? ruleDocument(rows[0]) : reportText(report)); return 0; }
  const states = rows.map((r) => ({ id: r.id, state: r.state }));
  if (args.json) out(JSON.stringify({ code, engagements: states, findings, unmeasured, ...(report && code === 0 ? { report: report.findings.map((t) => toFinding(t.row, t.trail)) } : {}), boundary: BOUNDARY }, null, 2));
  else out([...findings.map(findingLine), ...unmeasured.map((u) => `could not measure: ${u}`), ...(code ? [] : states.map((s) => `${s.id}: every part is written${s.state === 'draft' ? '. DRAFT: nobody signed it and it permits nothing' : `, ${s.state}`}`)), BOUNDARY, ...all.notices.map((n) => `Notice: ${n}`)].map(plain).join('\n'));
  return code;
}

if (startedDirectly(import.meta.url)) {
  process.exitCode = await run(process.argv.slice(2)).catch((e) => { console.log(`could not measure: ${plain(e.message)}`); return 2; });
}
