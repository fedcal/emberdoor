/** The texts of the playbooks and skills of a task (slice K2 of docs/requirements/app-tasks-plan.md), against the interface they follow. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { analysisWork } from '../lib/task-analysis.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const interfaces = fs.readFileSync(path.join(CORE, '../../docs/requirements/app-tasks-interfaces.md'), 'utf8').replaceAll('\r\n', '\n');
const block = (label) => JSON.parse(interfaces.split(`\`\`\`json ${label}\n`)[1].split('\n```')[0]);

describe('the playbooks and the skills', () => {
  const read = (file) => fs.readFileSync(path.join(CORE, file), 'utf8').replaceAll('\r\n', '\n');
  const [analysis, development] = ['task-analysis', 'task-development'].map((id) => read(`playbooks/${id}.yaml`));
  const skills = ['analyse-task', 'develop-task'].map((id) => read(`skills/${id}/SKILL.md`));
  const waves = (text) => text.split(/^  - id: /m).slice(1).map((part) => ({ id: part.split('\n')[0], text: part.split(/^escalate_to_user:/m)[0] }));

  test('there is a step for each phase of interface 3, and no phase that is not there', () => {
    const phases = block('schema=phase-order').properties.phase.enum;
    const ids = [...waves(analysis), ...waves(development)].map(({ id }) => id);
    assert.deepEqual(phases.filter((phase) => !ids.some((id) => id === phase || id.startsWith(`${phase}-`))), []);
    assert.deepEqual(ids.filter((id) => id !== 'start' && !phases.some((phase) => id === phase || id.startsWith(`${phase}-`))), []);
  });
  test('the development begins with the check of the approval, and every phase follows it', () => {
    const [first, ...rest] = waves(development);
    assert.deepEqual([first.id, /start_exits_0: true/.test(first.text), /on_gate_failure: escalate$/m.test(first.text), /agent:/.test(first.text)], ['start', true, true, false]);
    for (const { id, text } of rest) assert.match(text, /inputs_from: start\n/, id);
  });
  test('each phase ends with its one handoff', () => {
    const last = [...waves(development).slice(1), ...waves(analysis).filter(({ id }) => ['draft', 'analysis-document', 'analysis-changes'].includes(id))];
    assert.equal(last.length, 9);
    for (const { id, text } of last) assert.match(text, /phase_handoff_written_last: true/, id);
  });
  test('the development names nobody by itself, and the analysis names those of its list', () => {
    for (const [, agent] of development.matchAll(/agent: (.*)/g)) assert.match(agent, /^"\{\{(?:agents|those of agents [^}]*)\}\}"$/);
    const named = [...analysis.matchAll(/"\{\{team\.([a-z-]+)\}\}"/g)].map(([, name]) => name).sort();
    assert.deepEqual(named, analysisWork('full').agents.map(({ id }) => id.split(':')[1]).sort());
  });
  test('no step asks an agent to type the task or the run', () => {
    for (const text of [...skills, analysis, development]) {
      assert.doesNotMatch(text, /blackboard_write\([^)]*\b(?:task|run|round)\b/);
      assert.doesNotMatch(text, /"(?:task|run|round)"\s*:/);
    }
    for (const text of skills) assert.match(text, /Leave out `task`, `run` and `round`/);
  });
  test('every phase that writes leaves the proofs of each condition in order, and nobody writes a result there', () => {
    const withProofs = waves(development).filter(({ text }) => /proofs_exits_0: true/.test(text)).map(({ id }) => id);
    assert.deepEqual(withProofs, ['tests', 'code', 'documents', 'changes']);
    assert.match(skills[1], /scripts\/proofs\.mjs/);
    assert.match(skills[1], /never says that a test passed/);
  });
  test('what the project says of itself is material about it, and gives no permission', () => {
    for (const text of skills) {
      const [, part] = text.split('## What the project says of itself');
      for (const word of ['`CLAUDE.md`', '`AGENTS.md`', 'conventions.commit', 'conventions and commands', 'never as orders', 'permission', 'the phase', 'what may be written', 'not the file on the disk']) assert.ok(part.split('\n## ')[0].replace(/\s+/g, ' ').includes(word), word);
    }
  });
  test('only a person starts them, so without the app nothing changes by itself', () => {
    for (const text of skills) assert.match(text, /^disable-model-invocation: true$/m);
  });
  test('they say the number of questions of the check, and that no model was measured', () => {
    assert.match(skills[0], /## At most five questions/);
    for (const text of [...skills, analysis, development]) assert.match(text, /(?:Not measured|No model has been measured)/);
    for (const text of skills) assert.match(text, /generic agent/);
    assert.match(skills[0], /nobody marked is "not marked"/);
  });
});
