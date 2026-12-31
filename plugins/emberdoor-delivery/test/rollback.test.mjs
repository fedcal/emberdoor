// M156 · the way back, and what happens when it fails too: REQ-DELIV-040, -046, -047.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { entryOf, fileOfRun, haltOf } from '../lib/environment-runs.mjs';
import { renderPromote } from '../lib/promote.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { at, digestsOf, person } from './fixtures/history.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';

let c;
afterEach(async () => { await c?.close(); c = null; });
after(cleanTemps);
const production = (t) => t.environments.find((e) => e.role === 'production');
const [OLD, NEW] = [digestsOf('r5'), digestsOf('r6')];
const MIXED = [OLD[0], NEW[1]];
const run = (n, more = {}) => ({ job: 'deployment', ended: 'bad', onMain: true, commit: 'a'.repeat(40), by: null, before: OLD, asked: NEW, after: MIXED, at: at(n), ref: `run/${2000 + n}`, ...more });
const resume = (n, more = {}) => run(n, { job: 'resume', ended: 'good', by: person('1002'), before: null, asked: null, after: OLD, ...more });

/** An approved release, and what happened in production before. */
async function approved(runs, options) {
  c ??= await cycle(options);
  c.upTo(145);
  c.p.state.environments.production = { id: 'production', runs };
  return c.promote();
}
const halted = (r) => r.promotion.checks.find((x) => x.id === 'not-halted');

describe('what halts an environment, and what ends the halt', () => {
  test('mixed digests, digests that nobody could see, and a way back that did not work halt it; a way back that worked does not', () => {
    assert.match(haltOf([run(10)]).reason, /other digests/);
    assert.match(haltOf([run(10, { after: null })]).reason, /nobody could see/);
    assert.match(haltOf([run(10, { after: NEW })]).reason, /the way back did not work/);
    assert.match(haltOf([run(10, { before: null })]).reason, /other digests/);
    assert.equal(haltOf([run(10, { after: OLD })]), null, 'it went back');
    assert.equal(haltOf([run(10, { after: NEW, ended: 'good' })]), null);
    assert.equal(haltOf([run(10, { asked: null, after: null })]), null, 'nothing was allowed, so nothing was deployed');
    assert.match(haltOf([run(10, { job: 'rehearsal' })]).reason, /did not come back/);
    assert.equal(haltOf([run(10, { job: 'rehearsal', after: OLD })]), null);
  });
  test('only a run of resume that a person started, from the default branch, after which every target was seen', () => {
    assert.equal(haltOf([run(10), resume(20)]), null);
    assert.equal(haltOf([resume(20), run(10)]), null, 'the order in which the platform lists them does not matter');
    for (const more of [{ by: null }, { ended: 'bad' }, { onMain: false }, { after: null }, { after: [] }, { job: 'rehearsal' }, { job: 'deployment', after: NEW, asked: NEW }]) {
      assert.ok(haltOf([run(10), resume(20, more)]), JSON.stringify(more));
    }
    assert.ok(haltOf([resume(5), run(10)]), 'an earlier one says nothing of what came after');
  });
});

describe('a halted production (-046)', () => {
  test('refuses every release until a person resumes it, and says what to do', async () => {
    const stopped = await approved([run(130)]);
    assert.equal(stopped.exitCode, 1, stopped.reason);
    assert.match(halted(stopped).reason, /production is halted: .*starts `resume` on the platform/);
    assert.equal(halted(stopped).ref, 'run/2130');
    const again = await approved([run(130), resume(135)]);
    assert.equal(again.exitCode, 0, again.reason);
  });
  test('a halt in development stops a task too', async () => {
    c = await cycle();
    c.upTo(56);
    c.p.state.environments.development = { id: 'development', runs: [run(30)] };
    const r = await c.promote({ check: 'development', task: 'ORD-142', commit: c.commit });
    assert.deepEqual([r.exitCode, halted(r).status], [1, 'fail']);
  });
  test('when the platform does not say, it is no yes', async () => {
    c = await cycle();
    c.upTo(145);
    c.p.state.environments.production = { raw: { status: 500, json: {} } };
    const r = await c.promote();
    assert.deepEqual([r.exitCode, halted(r).status], [2, 'could-not-measure']);
  });
});

describe('the record cannot end a halt, and cannot hide one (-040)', () => {
  const byHand = (entry) => { const { path, bytes } = fileOfRun(entryOf({ tenant: 'orders' }, 'production', entry)); c.addToRecord(path, bytes); };
  test('an end written by hand, with no run behind it or with a run that did something else, is refused', async () => {
    for (const platformSays of [[run(130)], [run(130), resume(135, { ended: 'bad' })]]) {
      await approved(platformSays);
      byHand(resume(136));
      const r = await c.promote();
      assert.equal(r.exitCode, 1, r.reason);
      assert.equal(halted(r).status, 'fail');
      await c.close();
      c = null;
    }
  });
  test('a halt that the record does not hold is computed again from the failed run', async () => {
    c = await cycle();
    c.upTo(145);
    c.p.state.environments.production = { id: 'production', runs: [] };
    assert.equal((await c.promote()).exitCode, 0);
    assert.ok(!Object.keys(c.p.record()).some((f) => f.startsWith('environments/production/')), 'the record knows of no halt');
    c.p.state.environments.production = { id: 'production', runs: [run(130)] };
    const r = await c.promote({ 'read-only': true });
    assert.deepEqual([r.exitCode, halted(r).status], [1, 'fail']);
  });
});

describe('a release that cannot go back (-047)', () => {
  const forward = (rollback) => ({ tenant: tenant((t) => { production(t).rollback = rollback; }) });
  test('is refused when the delivery file names no way to repair', async () => {
    const r = await approved([], forward({ strategy: 'forward-only' }));
    assert.equal(r.exitCode, 1);
    assert.match(r.promotion.checks.find((x) => x.id === 'rollback').reason, /cannot be rolled back, and the delivery file names no way to repair/);
    assert.match(renderPromote(r).split('\n')[0], /cannot be rolled back/);
  });
  test('with one it goes on, and the first line still says that it cannot be rolled back', async () => {
    const r = await approved([], forward({ strategy: 'forward-only', runbook: '.emberdoor/runbooks/repair.md' }));
    assert.equal(r.exitCode, 0, r.reason);
    assert.match(renderPromote(r).split('\n')[0], /cannot be rolled back/);
    assert.deepEqual(r.rollback, { possible: false, rehearsal: null });
  });
  test('and one whose way back nobody wrote down is refused', async () => {
    const r = await approved([], { tenant: tenant((t) => { delete production(t).rollback; }) });
    assert.equal(r.exitCode, 1);
    assert.match(r.promotion.checks.find((x) => x.id === 'rollback').reason, /does not say how to come back/);
  });
});
