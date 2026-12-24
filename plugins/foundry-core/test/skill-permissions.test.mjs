/**
 * `allowed-tools` approves without asking. A skill that reads files or pages other people wrote may
 * not pre-approve a whole shell, any write or any address. Review of 2026-12-24, M10.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Released before this rule. They are narrowed in a change of their own; no name is added here. */
const EARLIER = new Set(`foundry-ai/build-eval-suite foundry-ai/build-rag-pipeline foundry-ai/design-agent-tools
foundry-business/audit-agent-fleet foundry-business/design-role-fleet foundry-business/grade-evidence foundry-business/review-decisions
foundry-data/evaluate-model foundry-data/explore-dataset foundry-data/productionise-notebook foundry-data/train-model
foundry-dev/audit-accessibility foundry-dev/design-api-contract foundry-dev/harden-headers foundry-dev/secret-hygiene foundry-dev/security-review foundry-dev/ux-review
foundry-growth/audit-personal-brand foundry-growth/build-audience foundry-growth/prepare-fundraise foundry-oss/bootstrap-oss
foundry-quality/define-slo foundry-quality/perf-budget foundry-quality/postmortem foundry-quality/quarantine-flaky foundry-quality/test-plan
foundry-research/write-readme`.split(/\s+/));

const WIDE = /(?:^|[\s,])(?:(?:Bash|Write|Edit|NotebookEdit|WebFetch|WebSearch)(?=$|[\s,])|Bash\(\*|Bash\(foundry(?:\.mjs)? \*\))/;

test('no newer skill pre-approves a whole shell, any write or any address', () => {
  const wide = fs.readdirSync(PLUGINS).flatMap((plugin) => {
    const dir = path.join(PLUGINS, plugin, 'skills');
    return (fs.existsSync(dir) ? fs.readdirSync(dir) : []).flatMap((skill) => {
      const file = path.join(dir, skill, 'SKILL.md');
      if (!fs.existsSync(file) || EARLIER.has(`${plugin}/${skill}`)) return [];
      const allowed = /^allowed-tools:\s*(.*)$/m.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? '';
      return WIDE.test(allowed) ? [`${plugin}/${skill}: ${allowed}`] : [];
    });
  });
  assert.deepEqual(wide, []);
});
