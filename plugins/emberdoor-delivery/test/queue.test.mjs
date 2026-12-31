// M155 · check reads the queue of the jobs that deploy: REQ-DELIV-033, -042.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanTemps, emberdoor, emberdoorJson, project, tenant } from './fixtures/project.mjs';
import { generated, workflow } from './fixtures/pipeline.mjs';

after(cleanTemps);
const deploy = (queue, { on = 'push', environment = 'acceptance' } = {}) => ['name: d', `on: ${on}`, 'permissions: {}', 'jobs:', '  ship:', '    runs-on: ubuntu-latest', ...(environment ? [`    environment: ${environment}`] : []), ...queue.map((l) => `    ${l}`), '    steps:', '      - run: node deploy/deploy.mjs', '        env: { EMBERDOOR_ENVIRONMENT: production }', ''].join('\n');
const part = (r) => r.data.capabilities.find((c) => c.id === 'pipeline-files');
function checked(text, edit = (t) => t) {
  const dir = project(tenant(edit));
  workflow(dir, 'ship.yml', text);
  return emberdoorJson(dir, ['check']);
}
const codes = (r) => part(r).notes.map((n) => n.code);

describe('a queue that can drop a run', () => {
  test('a group without queue: max is found, and the file is named', () => {
    for (const queue of [['concurrency: ship'], ['concurrency:', '  group: ship', '  cancel-in-progress: false'], ['concurrency: { group: ship, queue: single }']]) {
      const r = checked(deploy(queue));
      assert.equal(r.status, 1, r.all);
      const note = part(r).notes.find((n) => n.code === 'queue-drops');
      assert.deepEqual(note.values, { file: '.github/workflows/ship.yml', job: 'ship', what: 'waiting' });
      assert.equal(part(r).finding, true);
    }
  });

  test('one that stops the run in progress is found too, and so is a group of the whole workflow', () => {
    assert.equal(part(checked(deploy(['concurrency: { group: ship, cancel-in-progress: true, queue: max }']))).notes[0].values.what, 'running');
    assert.ok(codes(checked(deploy([]).replace('permissions: {}', 'permissions: {}\nconcurrency: all'))).includes('queue-drops'));
  });

  test('with queue: max, or with no group, nothing is dropped', () => {
    for (const queue of [['concurrency: { group: ship, cancel-in-progress: false, queue: max }'], []]) {
      const r = checked(deploy(queue));
      assert.equal(r.status, 0, r.all);
      assert.equal(part(r).state, 'configured');
    }
  });

  test('the queue of a job that deploys nothing is nobody\'s business', () => {
    assert.equal(checked(deploy(['concurrency: { group: docs, cancel-in-progress: true }'], { environment: 'github-pages' }).replace('EMBERDOOR_ENVIRONMENT: production', 'X: y')).status, 0);
  });
});

describe('production', () => {
  const free = (t) => { const p = t.environments.find((e) => e.role === 'production'); p.approval = 'manual'; };
  test('with nothing that holds it, a job started by an event is found, and one that a person starts is told', () => {
    const itself = checked(deploy([], { environment: 'production' }), free);
    assert.ok(codes(itself).includes('production-by-itself'), itself.all);
    assert.equal(itself.status, 1);
    const hand = checked(deploy([], { environment: 'production', on: 'workflow_dispatch' }), free);
    assert.ok(codes(hand).includes('production-started-by-hand'));
    assert.equal(part(hand).finding, false);
  });
  test('a job that deploys there outside the environment is found, because no approval stops it', () => {
    const r = checked(deploy([], { environment: null }));
    assert.ok(codes(r).includes('production-hidden'), r.all);
    assert.equal(r.status, 1);
  });
});

test('a file that cannot be read is not a file without problems: exit 2, and the file is named', () => {
  const r = checked(`x: &a 1\n${deploy(['concurrency: { group: ship, queue: max }'])}`);
  assert.equal(r.status, 2, r.all);
  assert.equal(part(r).state, 'could-not-measure');
  assert.deepEqual(part(r).reason.values.files.length, 1);
});

test('the pipeline that Emberdoor makes passes its own check, and a project without one is told how to get it', () => {
  const made = generated();
  workflow(made.folder, 'emberdoor-delivery.yml', made.text);
  const r = emberdoorJson(made.folder, ['check']);
  assert.equal(r.status, 0, r.all);
  assert.equal(part(r).state, 'configured');
  assert.match(emberdoor(project(tenant()), ['check']).out, /emberdoor delivery pipeline/);
});
