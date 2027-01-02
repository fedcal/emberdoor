/**
 * `allowed-tools` approves without asking. A skill that reads files or pages other people wrote may
 * not pre-approve a whole shell, any write or any address. Review of 2026-12-24, M10.
 *
 * A skill with `disable-model-invocation: true` is started by a person only. "You can't preload skills that set" it
 * (https://code.claude.com/docs/en/sub-agents, read 2026-12-31), so an agent that lists one never sees its text.
 */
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

test('no agent lists in `skills:` a skill that only a person starts', () => {
  const front = (file) => /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? '';
  const names = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);
  const plugins = fs.readdirSync(PLUGINS);
  const closed = new Set(plugins.flatMap((plugin) => names(path.join(PLUGINS, plugin, 'skills')).filter((skill) => {
    const file = path.join(PLUGINS, plugin, 'skills', skill, 'SKILL.md');
    return fs.existsSync(file) && /^disable-model-invocation:\s*true\b/m.test(front(file));
  }).map((skill) => `${plugin}:${skill}`)));
  assert.ok(closed.size > 0, 'none found: this test would measure nothing');
  const lost = plugins.flatMap((plugin) => names(path.join(PLUGINS, plugin, 'agents')).filter((f) => f.endsWith('.md')).flatMap((f) => {
    const block = /^skills:([^\n]*(?:\r?\n[ \t]*-[^\n]*)*)/m.exec(front(path.join(PLUGINS, plugin, 'agents', f)))?.[1] ?? '';
    return (block.match(/[\w-]+(?::[\w-]+)?/g) ?? []).map((name) => (name.includes(':') ? name : `${plugin}:${name}`))
      .filter((name) => closed.has(name)).map((name) => `${plugin}:${f.slice(0, -'.md'.length)} lists ${name}`);
  }));
  assert.deepEqual(lost, []);
});
