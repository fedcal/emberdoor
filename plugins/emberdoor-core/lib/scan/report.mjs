/** The report wrapper around `finding.v1`, and the exit code (violation > not measured > clean). */
import fs from 'node:fs';
import { SEVERITIES } from './limits.mjs';

// Read when a report is written, not on import: the CLI loads this module for every command, and a damaged
// manifest must not turn the exit code of another command into "findings".
const version = () => JSON.parse(fs.readFileSync(new URL('../../.claude-plugin/plugin.json', import.meta.url), 'utf8')).version;
const rank = (s) => SEVERITIES.indexOf(s);
const RUNNING = new Set(['active', 'project-local', 'plugin-installed', 'plugin-manifest', 'hook-code']);
/** Said beside a clean verdict: what no rule here looks for. */
export const NOT_COVERED = Object.freeze([
  'instructions written in ordinary words, in any language',
  'encoded or disguised commands beyond the shapes of --list-rules',
  'persistence, destruction and weakened settings beyond the few shapes listed',
  'what an MCP server, a package or a program does',
]);
const order = (a, b) => rank(a.severity) - rank(b.severity)
  || [a.ruleId, a.layer, a.path].join('\0').localeCompare([b.ruleId, b.layer, b.path].join('\0'), 'en')
  || (a.line ?? 0) - (b.line ?? 0) || a.fingerprint.localeCompare(b.fingerprint, 'en');

const asFinding = (f, rule) => ({
  schema: 'finding.v1',
  producedBy: 'emberdoor-scan',
  id: `scan-${f.fingerprint}`,
  severity: rule.severity,
  category: rule.category,
  title: rule.title,
  summary: `${f.ruleId}: ${rule.title}${f.detail ? ` (${f.detail})` : ''}. ${rule.enables}`.slice(0, 600),
  failureScenario: rule.enables,
  location: { file: f.path, ...(f.line ? { line: f.line } : {}) },
  remediation: rule.remediation,
  confidence: rule.heuristic ? 'low' : rule.patterns ? 'medium' : 'high',
  evidence: [{ kind: 'file', ref: f.line ? `${f.path}:${f.line}` : f.path }],
});

/** violation | advisory | review | not-running | baselined | suppressed */
function statusOf(f, rule, { failOn, failOnTemplates, triage }) {
  const decided = triage(f);
  if (decided) return decided;
  if (f.review) return { status: 'review' };
  if (!RUNNING.has(f.sourceKind) && !rule.anyKind && !failOnTemplates) return { status: 'not-running' };
  if (rule.heuristic) return { status: 'review' };
  return { status: rank(rule.severity) <= rank(failOn) ? 'violation' : 'advisory' };
}

const tally = (items, key) => Object.fromEntries([...new Set(items.map(key))].sort().map((k) => [k, items.filter((i) => key(i) === k).length]));

export function buildReport({ o, today, preset = null, effective = null, results = null, triage = null, failOn = 'high', ledger = null, stopped = null, stoppedIn = '.' }) {
  const base = {
    tool: { name: 'emberdoor-scan', version: version() },
    scannedAt: new Date().toISOString(),
    today,
    mode: o.target ? 'path' : 'machine',
    scope: o.target ? null : o.scope,
    failOn,
  };
  if (stopped) {
    return { ...base, layers: [], rules: null, findings: [], couldNotMeasure: [{ layer: 'decisions', path: stoppedIn, reason: stopped }], defences: [], notes: [], counts: {}, exitCode: 2, verdict: 'could-not-measure' };
  }
  const findings = results.findings.map((f) => {
    const rule = effective.rules.get(f.ruleId);
    return { ...f, severity: rule.severity, surface: rule.surface, enables: rule.enables, ...statusOf(f, rule, { failOn, failOnTemplates: o.failOnTemplates, triage }), finding: asFinding(f, rule) };
  }).sort(order);
  const violations = findings.filter((f) => f.status === 'violation').length;
  const exitCode = violations ? 1 : results.couldNotMeasure.length ? 2 : 0;
  const open = findings.filter((f) => (f.status === 'advisory' || f.status === 'review') && f.severity !== 'info');
  const inExamples = findings.some((f) => f.status === 'not-running' && rank(f.severity) <= rank('high'));
  const verdict = violations ? 'fail' : exitCode === 2 ? 'could-not-measure' : open.length || inExamples ? 'warn' : 'no-known-pattern';
  return {
    ...base,
    layers: results.layers,
    rules: { preset, effective: [...effective.rules.keys()].sort(), disabled: effective.disabled, regraded: effective.regraded },
    findings,
    couldNotMeasure: results.couldNotMeasure,
    ledger,
    notCovered: NOT_COVERED,
    defences: results.defences,
    notes: results.notes,
    counts: { bySeverity: tally(findings, (f) => f.severity), byStatus: tally(findings, (f) => f.status) },
    exitCode,
    verdict,
  };
}
