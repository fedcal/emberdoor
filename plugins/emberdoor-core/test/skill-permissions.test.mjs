/**
 * `allowed-tools` approves without asking. A skill that reads files or pages other people wrote may
 * not pre-approve a whole shell, any write or any address. Review of 2026-12-24, M10.
 */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Released before this rule. They are narrowed in a change of their own; no name is added here. */
const EARLIER = new Set(`emberdoor-ai/build-eval-suite emberdoor-ai/build-rag-pipeline emberdoor-ai/design-agent-tools
emberdoor-business/audit-agent-fleet emberdoor-business/design-role-fleet emberdoor-business/grade-evidence emberdoor-business/review-decisions
emberdoor-data/evaluate-model emberdoor-data/explore-dataset emberdoor-data/productionise-notebook emberdoor-data/train-model
emberdoor-dev/audit-accessibility emberdoor-dev/design-api-contract emberdoor-dev/harden-headers emberdoor-dev/secret-hygiene emberdoor-dev/security-review emberdoor-dev/ux-review
emberdoor-growth/audit-personal-brand emberdoor-growth/build-audience emberdoor-growth/prepare-fundraise emberdoor-oss/bootstrap-oss
emberdoor-quality/define-slo emberdoor-quality/perf-budget emberdoor-quality/postmortem emberdoor-quality/quarantine-flaky emberdoor-quality/test-plan
emberdoor-research/write-readme`.split(/\s+/));

const WIDE = /(?:^|[\s,])(?:(?:Bash|Write|Edit|NotebookEdit|WebFetch|WebSearch)(?=$|[\s,])|Bash\(\*|Bash\(emberdoor(?:\.mjs)? \*\))/;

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
