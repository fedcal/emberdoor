// The "Scan wide, strike narrow" eval harness (evals/lateral-strike, M13). Nothing here spawns
// `claude`: the runner is injected. The dataset is frozen, so its hash is pinned.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { splitFor, materialiseArm, gradeItem, pairedBootstrap, mcnemarExact, minimumDetectableEffect, decide, MARKER, POINTER, ARMS } from '../../../evals/lateral-strike/lib.mjs';
import { loadDataset, planRuns, runEval, DATASET } from '../../../evals/lateral-strike/run.mjs';
import { BEGIN, renderBlock } from '../../../scripts/lib/lateral-card.mjs';

const DATASET_SHA256 = 'b504d005e2a158a6e160d4a9061f2cddf5f55d7deaeda62cf50f96971ec09c5a';
const items = loadDataset();

describe('dataset.v1 (frozen)', () => {
  test('is byte-identical to the frozen version', () => {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(DATASET)).digest('hex'), DATASET_SHA256);
  });
  test('every item has id, input, checks, provenance, class source and a split that follows its cluster', () => {
    const ids = new Set();
    for (const it of items) {
      assert.ok(it.id && it.input && it.checks.length && it.source.parent, it.id);
      assert.equal(it.synthetic, false);
      assert.equal(it.labelSource, 'heuristic');
      assert.equal(it.split, splitFor(it.cluster));
      assert.ok(!ids.has(it.id)); ids.add(it.id);
    }
  });
  test('reviewer inputs never quote the commit subject (leakage)', () => {
    for (const it of items.filter((i) => i.family === 'reviewer')) assert.ok(!it.input.includes(it.source.subject), it.id);
  });
  test('the held-out slice exists and shares no cluster with dev', () => {
    const dev = new Set(items.filter((i) => i.split === 'dev').map((i) => i.cluster));
    const held = items.filter((i) => i.split === 'heldout');
    assert.ok(held.length > 0);
    assert.ok(held.every((i) => !dev.has(i.cluster)));
  });
});

describe('arms', () => {
  const agent = `---\nname: x\n---\n\n# X\n\nBody.\n\n${renderBlock('card')}\n\nMore.\n`;
  test('C0 strips the block, C1/C2 keep it with the marker, C3 swaps in the pointer', () => {
    assert.ok(!materialiseArm('C0', agent, 'card').agent.includes(BEGIN));
    assert.equal(materialiseArm('C0', agent, 'card').promptPrefix, '');
    assert.ok(materialiseArm('C1', agent, 'card').agent.includes(BEGIN));
    assert.ok(materialiseArm('C1', agent, 'card').promptPrefix.startsWith(MARKER));
    assert.match(materialiseArm('C2', agent, 'card').promptPrefix, /strike\.v1 record is required/);
    const c3 = materialiseArm('C3', agent, 'card');
    assert.ok(!c3.agent.includes(BEGIN) && c3.agent.includes(POINTER));
    assert.throws(() => materialiseArm('C9', agent, 'card'));
  });
});

describe('harness', () => {
  test('a dry plan multiplies items x arms x k, and a fake runner grades without spawning', async () => {
    const runs = planRuns(items, { k: 3, split: 'dev', limit: 2 });
    assert.equal(runs.length, 2 * Object.keys(ARMS).length * 3);
    const pilotFile = Object.fromEntries(runs.map((r) => [r.item.agent, `---\nname: ${r.item.agent}\n---\n\nBody.\n`]));
    const seen = [];
    const fake = async (run, m) => { seen.push(m.promptPrefix); return { text: `${run.item.reference.files[0]}\nSTRIKE: skip (clear) - lookup`, usage: { output_tokens: 10 } }; };
    const results = await runEval(runs, fake, { pilotFile, card: 'card' });
    assert.equal(results.length, runs.length);
    assert.ok(seen.some((p) => p === '') && seen.some((p) => p.startsWith(MARKER)));
    assert.ok(results.every((r) => Object.values(r.checks).every((v) => v !== false)), 'a mentioned reference file and a STRIKE line pass; a missing artifact is unknown');
  });
  test('a check that needs execution is unknown, never a pass', () => {
    const r = gradeItem({ checks: [{ id: 't', type: 'tests-pass' }, { id: 'c', type: 'contract-valid', schema: 'adr.v1' }] }, { text: '' });
    assert.deepEqual(r, { t: null, c: null });
  });
});

describe('statistics and decision rule', () => {
  test('paired bootstrap is reproducible and brackets the true delta', () => {
    const pairs = Array.from({ length: 60 }, (_, i) => ({ base: [i % 4 === 0 ? 1 : 0], arm: [i % 2 === 0 ? 1 : 0] }));
    const a = pairedBootstrap(pairs, { seed: 7 });
    assert.deepEqual(a, pairedBootstrap(pairs, { seed: 7 }));
    assert.ok(a.low <= a.delta && a.delta <= a.high);
    assert.ok(Math.abs(a.delta - 0.25) < 1e-9);
    assert.deepEqual(pairedBootstrap([]), { n: 0, delta: null, low: null, high: null });
  });
  test('exact McNemar matches known values', () => {
    assert.equal(mcnemarExact(0, 0), 1);
    assert.ok(Math.abs(mcnemarExact(1, 9) - 0.021484375) < 1e-12);
    assert.equal(mcnemarExact(5, 5), 1);
  });
  test('minimum detectable effect on the 66 dev items is about 15 points at a 0.2 discordant share', () => {
    assert.ok(Math.abs(minimumDetectableEffect(66, 0.2) - 0.154) < 0.001);
  });
  test('decide passes only with non-inferior rigor, tokens in budget and a CI above zero', () => {
    const good = { complicated: { primary: { low: 0.02 }, rigor: { unverifiedClaimRate: { high: 0.01 } }, tokenRatio: 1.2 }, clear: { rigor: {}, tokenRatio: 1.01 } };
    assert.equal(decide(good).pass, true);
    assert.equal(decide({ ...good, clear: { rigor: {}, tokenRatio: 1.1 } }).pass, false);
    assert.equal(decide({ complicated: { ...good.complicated, primary: { low: -0.01 } } }).pass, false);
    assert.equal(decide({ complicated: { ...good.complicated, rigor: { unverifiedClaimRate: { high: 0.06 } } } }).pass, false);
  });
});
