/**
 * SARIF 2.1.0 (REQ-ECCX-009). The severity bands and the fingerprint key are those GitHub
 * documents for code scanning; no upload has been tried. CI validates the output against the official
 * schema (scripts/check-sarif-schema.mjs).
 */
import { loadCatalogue } from './catalogue.mjs';

export const SARIF_LIMIT = 25_000;
const SECURITY_SEVERITY = { critical: '9.5', high: '8.0', medium: '5.5', low: '2.0' };
const LEVEL = { critical: 'error', high: 'error', medium: 'warning', low: 'note', info: 'note' };

const descriptor = (rule) => ({
  id: rule.id,
  shortDescription: { text: rule.title },
  fullDescription: { text: rule.enables },
  help: { text: rule.remediation },
  properties: { ...(SECURITY_SEVERITY[rule.severity] ? { 'security-severity': SECURITY_SEVERITY[rule.severity] } : {}) },
});

const uri = (path) => path.replace(/\p{Surrogate}/gu, '\uFFFD').split('/').map(encodeURIComponent).join('/');

export function toSarif(report) {
  const kept = report.findings.slice(0, SARIF_LIMIT);
  const ids = [...new Set(kept.map((f) => f.ruleId))].sort();
  const byId = new Map(loadCatalogue().map((r) => [r.id, r]));
  const rules = ids.map((id) => descriptor({ ...byId.get(id), severity: kept.find((f) => f.ruleId === id).severity }));
  const results = kept.map((f) => ({
    ruleId: f.ruleId,
    ruleIndex: ids.indexOf(f.ruleId),
    level: f.status === 'violation' ? LEVEL[f.severity] : 'note',
    message: { text: f.finding.summary },
    locations: [{ physicalLocation: { artifactLocation: { uri: uri(f.path) }, region: { startLine: f.line ?? 1, startColumn: 1 } } }],
    partialFingerprints: { primaryLocationLineHash: f.fingerprint },
    properties: { layer: f.layer, sourceKind: f.sourceKind, status: f.status },
    ...(f.suppression ? { suppressions: [{ kind: 'external', justification: f.suppression.reason }] } : {}),
  }));
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: { driver: { name: report.tool.name, version: report.tool.version, informationUri: 'https://emberdoor.federicocalo.dev', rules } },
      automationDetails: { id: 'emberdoor/agent-surface/' },
      invocations: [{ executionSuccessful: !report.couldNotMeasure.length, toolExecutionNotifications: report.couldNotMeasure.map((c) => ({ level: 'warning', message: { text: `could not measure ${c.path}: ${c.reason}` } })) }],
      results,
      ...(report.findings.length > kept.length ? { properties: { truncated: report.findings.length - kept.length } } : {}),
    }],
  };
}
