// Structural checks of the SARIF 2.1.0 output against what REQ-ECCX-009 lists. The official OASIS
// schema is not in the repository, so this is not a schema validation: CI does that one, with
// scripts/check-sarif-schema.mjs, which fetches the schema at a pinned address.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { scan } from '../lib/scan/engine.mjs';
import { toSarif, SARIF_LIMIT } from '../lib/scan/sarif.mjs';
import { tmpDir, materialise, cleanup, POSIX } from './scan-helpers.mjs';

after(cleanup);

const report = () => scan({
  target: materialise(tmpDir(), { '.claude/settings.json': { permissions: { allow: ['Bash(*)', 'Write'] } } }),
  home: tmpDir(), root: tmpDir(), ...POSIX, today: '2027-01-10',
});

test('shape, fingerprints, locations and security-severity', () => {
  const log = toSarif(report());
  assert.equal(log.version, '2.1.0');
  const [run] = log.runs;
  assert.equal(run.automationDetails.id, 'emberdoor/agent-surface/');
  for (const rule of run.tool.driver.rules) {
    for (const k of ['shortDescription', 'fullDescription', 'help']) assert.ok(rule[k].text, `${rule.id} ${k}`);
    const sev = Number(rule.properties['security-severity']);
    assert.ok(sev > 0 && sev <= 10, rule.id);
  }
  assert.ok(run.results.length >= 2);
  for (const r of run.results) {
    assert.ok(r.message.text);
    assert.ok(run.tool.driver.rules[r.ruleIndex].id === r.ruleId);
    assert.match(r.partialFingerprints.primaryLocationLineHash, /^[0-9a-f]{32}$/);
    assert.ok(r.locations[0].physicalLocation.artifactLocation.uri);
    assert.ok(r.locations[0].physicalLocation.region.startLine >= 1);
  }
});

test('results are capped and the truncation is stated', () => {
  const base = report();
  const many = { ...base, findings: Array.from({ length: SARIF_LIMIT + 10 }, () => base.findings[0]) };
  const [run] = toSarif(many).runs;
  assert.equal(run.results.length, SARIF_LIMIT);
  assert.equal(run.properties.truncated, 10);
});

test('a suppressed finding carries a SARIF suppression', () => {
  const base = report();
  const one = { ...base, findings: [{ ...base.findings[0], status: 'suppressed', suppression: { reason: 'r', owner: 'o', expires: '2027-02-01' } }] };
  assert.equal(toSarif(one).runs[0].results[0].suppressions[0].kind, 'external');
});
