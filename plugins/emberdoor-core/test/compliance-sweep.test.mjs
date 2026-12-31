/** The compliance sweep says which pack it could not use, in the report and in the result (ROADMAP M112). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const source = fs.readFileSync(new URL('../workflows/compliance-sweep.js', import.meta.url), 'utf8').replace('export const meta', 'const meta');
const AsyncFunction = (async () => {}).constructor;
const CONTROL = { controlId: 'A-1', instrument: 'Law', requirement: 'Do it.' };

/** Runs the workflow with the agents played by `packs`: what the scout returns for each. */
async function sweep(packs) {
  const prompts = {};
  const agent = async (prompt, { label }) => {
    prompts[label] = prompt;
    if (label === 'profile') return { characteristics: {} };
    if (label.startsWith('scope:')) return packs[label.slice(6)];
    if (label.startsWith('assess:')) return { status: 'non-compliant', rationale: 'r', gap: 'g' };
    return 'The report.';
  };
  const parallel = (jobs) => Promise.all(jobs.map((j) => j()));
  const pipeline = (items, ...steps) => Promise.all(items.map(async (x) => { let v = x; for (const s of steps) v = await s(v, x); return v; }));
  const result = await new AsyncFunction('args', 'agent', 'parallel', 'pipeline', 'phase', 'log', source)({ jurisdictions: Object.keys(packs) }, agent, parallel, pipeline, () => {}, () => {});
  return { result, prompts };
}

test('a pack that is not there is named in the report, in its prompt and in the result, apart from those assessed', async () => {
  const { result, prompts } = await sweep({ eu: { controls: [CONTROL], totalInPack: 1 }, zw: { controls: [], totalInPack: 0, note: 'not found' }, fr: null, us: { controls: [], totalInPack: 9 } });
  assert.deepEqual(result.jurisdictions, ['eu', 'us']);
  assert.deepEqual(result.notCovered.map((n) => n.pack), ['zw', 'fr']);
  assert.match(prompts['gap-report'], /NOT COVERED.*zw.*fr/);
  assert.match(result.report, /^NOT COVERED: zw.*fr[\s\S]*The report\.$/, 'said even when the author of the report leaves it out');
});

test('with every pack there nothing is added, and with none there is no report and each is named', async () => {
  const all = await sweep({ eu: { controls: [CONTROL], totalInPack: 1 } });
  assert.deepEqual([all.result.report, all.result.notCovered], ['The report.', []]);
  const none = await sweep({ zw: null });
  assert.deepEqual([none.result.assessed, none.result.jurisdictions, none.result.notCovered.length], [0, [], 1]);
  assert.match(none.result.error, /not a clean bill/);
});
