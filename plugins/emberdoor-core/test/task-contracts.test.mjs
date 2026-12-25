/** The contracts of the desktop app's tasks (docs/requirements/app-tasks-plan.md, slice F3): approval.v1, task-rules.v1, handoff.v3, task-team.v1 of slice K2, and task-proofs.v1 of slice K6. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadSchema, validate } from '../lib/emberdoor.mjs';
import { contractProblems } from '../lib/contract-rules.mjs';
import { APPROVAL_RULES, CHOICE_RULES, HANDOFF, LIST_RULES, LOCAL_KEY, PROOF_RULES, RULES, SAFE_KEYS, TASK_EXAMPLES, TASK_INVALID, TASK_VALID, UNSAFE_KEYS } from './task-contract-fixtures.mjs';

const SCHEMA_DIR = fileURLToPath(new URL('../schemas/', import.meta.url));
const INTERFACES = fs.readFileSync(new URL('../../../docs/requirements/app-tasks-interfaces.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const IDS = ['approval.v1', 'task-rules.v1', 'handoff.v3', 'task-team.v1', 'task-proofs.v1'];

const schemaOf = (id) => {
  const loaded = loadSchema(id, SCHEMA_DIR);
  assert.ok(loaded, `${id} does not exist`);
  return loaded.schema;
};
/** As `emberdoor validate`, `contract_validate` and the hook do: the schema, then the rules it cannot hold. */
const check = (id, doc) => [...validate(schemaOf(id), doc, { schemaDir: SCHEMA_DIR }), ...contractProblems(id, doc)];

/** A block of the interface document, for example `schema=approval.v1`. */
function block(label) {
  const found = INTERFACES.split(`\`\`\`json ${label}\n`)[1]?.split('\n```')[0];
  assert.ok(found, `no block "${label}" in app-tasks-interfaces.md`);
  return JSON.parse(found);
}
const keyFields = () => [schemaOf('approval.v1').properties.subject.properties.id, schemaOf('handoff.v3').properties.task];
const NOTES = new Set(['$schema', '$id', 'title', 'description']);
/** A schema without what is only text. `inProperties`: the keys are names of fields, and one may be called "title". */
function bare(node, inProperties = false) {
  if (Array.isArray(node)) return node.map((n) => bare(n));
  if (node === null || typeof node !== 'object') return node;
  return Object.fromEntries(Object.entries(node).filter(([k]) => inProperties || !NOTES.has(k)).map(([k, v]) => [k, bare(v, !inProperties && k === 'properties')]));
}

for (const id of IDS) {
  describe(id, () => {
    test('is marked as incubating, under the address of the product', () => {
      const schema = schemaOf(id);
      assert.match(schema.description, /^Incubating: /);
      assert.equal(schema.$id, `https://emberdoor.federicocalo.dev/schemas/${id}.schema.json`);
    });
    test('its example passes', () => assert.deepEqual(check(id, TASK_VALID[id]), []));
    for (const [what, doc] of TASK_EXAMPLES.filter(([of]) => of === id).map(([, w, d]) => [w, d])) {
      test(`passes: ${what}`, () => assert.deepEqual(check(id, doc), []));
    }
    for (const [what, change, expected] of TASK_INVALID[id]) {
      test(`refused: ${what}`, () => {
        const errors = check(id, change(TASK_VALID[id]));
        assert.ok(errors.some((e) => e.includes(expected)), `expected "${expected}" in: ${errors.join('; ') || 'no error'}`);
      });
    }
  });
}

describe('what the rules refuse and the schema alone does not', () => {
  for (const [what, doc, expected] of [...APPROVAL_RULES, ...LIST_RULES, ...CHOICE_RULES, ...PROOF_RULES]) {
    test(`refused: ${what}`, () => {
      assert.deepEqual(validate(schemaOf(doc.schema), doc), [], 'the schema alone accepts it: the rule is needed');
      const errors = contractProblems(doc.schema, doc);
      assert.equal(errors.length, 1, errors.join('; '));
      assert.ok(errors[0].startsWith(expected), errors[0]);
    });
  }
  test('the rules answer for a document of any shape', () => {
    for (const doc of [{ members: null, approvers: null }, { members: [null, 'ada', []], approvers: { analysis: 'ada' } }, { members: 'ada', approvers: [] }]) {
      assert.deepEqual(contractProblems('task-rules.v1', doc), []);
    }
    for (const doc of [{ by: null, at: 5 }, { by: { provider: 'constructor', accountId: 'a' } }, { by: { provider: 'github', accountId: 583231 } },
      null, 'yes', [], {}, { subject: null }, { subject: [] }, { subject: { kind: 'other' } }, { subject: { kind: 'constructor' } }]) {
      assert.ok(Array.isArray(contractProblems('approval.v1', doc)));
    }
    for (const doc of [null, [], {}, { task: 5, changes: null }, { task: 'PRE-70', changes: [null, 'x', [], {}, { change: 'stands-in', by: null, at: 5 }] }]) {
      assert.ok(Array.isArray(contractProblems('task-team.v1', doc)));
    }
    for (const doc of [null, [], {}, { task: 5, conditions: null }, { conditions: [null, 'x', [], {}, { id: 5, proofs: [null, 'x', {}, { of: 'code', kind: 'constructor', file: 5 }] }] }]) {
      assert.ok(Array.isArray(contractProblems('task-proofs.v1', doc)));
    }
  });
});

test('approval.v1, task-rules.v1, task-team.v1 and task-proofs.v1 say what interfaces 1.2, 1.4 and 1.5 say, the texts apart', () => {
  for (const id of ['approval.v1', 'task-rules.v1', 'task-team.v1', 'task-proofs.v1']) {
    assert.deepEqual(bare(schemaOf(id)), bare(block(`schema=${id}`)), `${id}: change the interface document first, then the schema`);
    assert.deepEqual(TASK_VALID[id], block(`example=${id}`));
  }
});

test('an empty list of approvers is valid, and every place that has a list says that it means nobody', () => {
  assert.deepEqual(check('task-rules.v1', { ...RULES, approvers: { analysis: [] } }), []);
  const { description, properties } = schemaOf('task-rules.v1');
  const { approvers } = properties;
  for (const text of [description, approvers.description, approvers.properties.analysis.description]) {
    assert.match(text, /empty or missing[^.]*means nobody, never anybody/i);
  }
});

test('the key of a local task is valid, and is never a key of Jira or a number of GitHub', () => {
  // Jira: <project key>-<number>, whatever pattern the project key has. GitHub: the number of the issue.
  const taken = [/^[A-Z][A-Z0-9_]*-[0-9]+$/i, /^#?[0-9]+$/];
  for (const re of taken) assert.doesNotMatch(LOCAL_KEY, re);
  assert.match('LOCAL-1', taken[0], 'LOCAL-1 is a key of a Jira project called LOCAL, so the prefix alone is not enough');
  for (const p of keyFields()) assert.ok(p.description.includes(LOCAL_KEY));
  const form = /`(\^LOCAL-t[^`]+\$)`/.exec(INTERFACES)?.[1];
  assert.ok(form, 'the interface document gives the form of a local key');
  assert.match(LOCAL_KEY, new RegExp(form));
  assert.doesNotMatch('LOCAL-t1', new RegExp(form), 'a plain number would be the same on two computers');
});

test('a key that is not safe as a folder or a branch is refused, and one that only looks like it is not', () => {
  for (const { pattern } of keyFields()) {
    for (const key of UNSAFE_KEYS) assert.doesNotMatch(key, new RegExp(pattern));
    for (const key of SAFE_KEYS) assert.match(key, new RegExp(pattern));
    assert.ok(INTERFACES.includes(`// ${pattern}\n`), 'the key of 1.1 has the same form');
  }
});

test('the key in the files of a team and of the proofs has the form of the key of an approval', () => {
  for (const id of ['task-team.v1', 'task-proofs.v1']) {
    const problems = (task) => contractProblems(id, { ...TASK_VALID[id], task });
    for (const key of UNSAFE_KEYS) assert.equal(problems(key).length, 1, key);
    for (const key of SAFE_KEYS) assert.deepEqual(problems(key), [], key);
  }
});

test('git agrees that every accepted key can be a branch', () => {
  for (const key of SAFE_KEYS) assert.equal(spawnSync('git', ['check-ref-format', '--branch', key]).status, 0, key);
});

test('handoff.v3 is v2 with an optional task, run and round, and nothing else', () => {
  const [v2, v3] = [bare(schemaOf('handoff.v2')), bare(schemaOf('handoff.v3'))];
  const { task, run, round, ...rest } = v3.properties;
  assert.ok(task && run && round);
  assert.deepEqual({ ...v3, properties: { ...rest, schema: v2.properties.schema } }, v2);
  assert.deepEqual(check('handoff.v2', { ...HANDOFF, schema: 'handoff.v2', run: 'run-1' }), ['task', 'round', 'run'].map((name) => `#: unexpected property "${name}"`));
});
