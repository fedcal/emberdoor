// The role agents of M128 to M130 (marketing): listed, classed, and naming only what exists.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const PLUGIN = 'emberdoor-marketing';
const ROLES = ['content-editor', 'marketing-planner', 'social-manager', 'media-analyst', 'search-analyst', 'tracking-architect', 'communications-officer'];
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const data = (name) => JSON.parse(read(`../../emberdoor-core/data/${name}.json`));

test('each role agent is in the department register with a reason, and classed as it declares', () => {
  const listed = data('departments').departments.find((d) => d.id === PLUGIN).roles;
  const { classes, agents } = data('agent-classes');
  for (const role of ROLES) {
    assert.ok(listed.find((r) => r.agent === `${PLUGIN}:${role}`)?.reason?.length > 20, `${role} has no reason`);
    const body = read(`../agents/${role}.md`);
    const declared = { model: /^model: (\S+)/m.exec(body)[1], effort: /^effort: (\S+)/m.exec(body)[1] };
    assert.deepEqual(declared, classes[agents[role]?.class], role);
  }
});

test('an agent names only scripts and options that exist here', () => {
  for (const role of ROLES) {
    for (const [, script, options] of read(`../agents/${role}.md`).matchAll(/scripts\/([\w-]+\.mjs)"?([^`|\n]*)/g)) {
      const source = read(`../scripts/${script}`);
      for (const [, option] of options.matchAll(/--([\w-]+)/g)) {
        if (option !== 'root') assert.match(source, new RegExp(`['\`-]${option}['\` \\]]`), `${role}: ${script} has no --${option}`);
      }
    }
  }
});
