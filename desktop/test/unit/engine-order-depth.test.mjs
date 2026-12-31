/** How deep an analysis goes is chosen by a person before the start, and the skill is started with that word. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { workOf } from '../../src/computer/engine/claude/options.mjs';
import { DEPTHS, readOrder } from '../../src/core/engine/events.mjs';
import { inKernel } from '../repository.mjs';

const lineOf = (more) => workOf({ order: readOrder({ taskId: 'github:example/orders#70', phase: 'analysis', folder: '/w', team: ['emberdoor-core:context-broker'], materials: [], ...more }) }).message.content;

test('the command has the depth before the phase, as the skill reads it, and no word when nobody chose', async () => {
  for (const phase of ['analysis', 'analysis-changes']) {
    for (const depth of DEPTHS) assert.equal(lineOf({ phase, depth }), `/emberdoor-core:analyse-task ${depth} ${phase}`);
    for (const more of [{}, { depth: null }]) assert.equal(lineOf({ phase, ...more }), `/emberdoor-core:analyse-task ${phase}`);
  }
  assert.equal(lineOf({ phase: 'draft' }), '/emberdoor-core:analyse-task draft');
  const skill = await readFile(inKernel('skills/analyse-task/SKILL.md'), 'utf8');
  assert.ok(skill.includes(`[key] [${DEPTHS.join('|')}] [analysis|analysis-changes|draft]`), 'in the order of its hint');
});
