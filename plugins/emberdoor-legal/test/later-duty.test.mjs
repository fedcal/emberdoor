/**
 * A duty that starts on a later day is reported as "applies from <day>", apart from the ranking, and never as a gap.
 * The status list of compliance-check.v1 is published, so the outcome uses a status that every ranking already leaves out.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const plugins = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, plugins), 'utf8').replace(/\s+/g, ' ');
const RULE = 'emberdoor-legal/skills/compliance-scan/references/evidence-standards.md';

test('the outcome fits the published contract and a status no ranking takes', () => {
  const schema = JSON.parse(readFileSync(new URL('emberdoor-core/schemas/compliance-check.v1.schema.json', plugins), 'utf8'));
  assert.ok(schema.properties.status.enum.includes('not-applicable'));
  assert.match(read(RULE), /`status: "not-applicable"`.*`rationale` that begins `Applies from YYYY-MM-DD`/);
  assert.match(read('emberdoor-legal/skills/compliance-scan/references/gap-report.md'), /`non-compliant` → `partial` → `undetermined`\. Compliant and not-applicable do not appear in the ranked section/);
});

test('the rule is per duty, takes the day from the pack and today from the clock', () => {
  const rule = read(RULE);
  for (const wanted of [/each duty of the control separately/i, /`date -I`/, /never from memory/, /never goes in `gap`, in a `risk\.v1`/, /Only some start later/, /Several days are possible/]) assert.match(rule, wanted);
});

test('every part that gives or ranks a status follows the rule', () => {
  const followers = ['agents/compliance-engine.md', 'agents/ai-governance-analyst.md', 'agents/privacy-engineer.md', 'agents/accessibility-compliance-analyst.md',
    'skills/compliance-scan/SKILL.md', 'skills/compliance-scan/references/gap-report.md', 'packs/PACK-FORMAT.md'];
  for (const file of followers) assert.match(read(`emberdoor-legal/${file}`), /applies from (YYYY-MM-DD|<day>)/i, file);
  const sweep = read('emberdoor-core/workflows/compliance-sweep.js');
  assert.match(sweep, /Applies from YYYY-MM-DD.*Applies from YYYY-MM-DD/, 'the assessor and the report writer');
});

test('the report lists these duties apart, by day', () => {
  const report = read('emberdoor-legal/skills/compliance-scan/references/gap-report.md');
  assert.match(report, /## Applies from a later day/);
  assert.match(report, /applies from a later day \(emitted as not-applicable\) \| n \|/);
});
