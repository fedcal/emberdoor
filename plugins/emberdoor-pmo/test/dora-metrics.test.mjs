// emberdoor-pmo teaches the metric set DORA publishes (#291): five metrics in two groups, as read on
// https://dora.dev/guides/dora-metrics/ (last updated 2026-01-05, accessed 2026-12-24).
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const PMO = 'plugins/emberdoor-pmo';
const FULL = [`${PMO}/agents/flow-analyst.md`, `${PMO}/skills/forecast-delivery/references/dora.md`];
const MENTIONS = [
  ...FULL,
  `${PMO}/README.md`,
  `${PMO}/skills/forecast-delivery/SKILL.md`,
  `${PMO}/skills/forecast-delivery/references/flow-metrics.md`,
  'site/src/content/docs/en/plugins/pmo.md',
  'site/src/content/docs/it/plugins/pmo.md',
];
const METRICS = ['Change lead time', 'Deployment frequency', 'Failed deployment recovery time', 'Change fail rate', 'Deployment rework rate'];
// What the four-key model called things, and how it was grouped.
const RETIRED = /four (DORA )?keys|quattro chiavi|lead time for changes|change failure rate|two (speed|stability) keys|two (are|describe) stability/i;

describe('DORA metrics', () => {
  test('no emberdoor-pmo file or page presents the four-key model as current', () => {
    const stale = MENTIONS.filter((p) => RETIRED.test(read(p)));
    assert.deepEqual(stale, []);
  });

  test('the agent and the reference name all five metrics and cite the dated source', () => {
    for (const file of FULL) {
      const text = read(file);
      for (const metric of METRICS) assert.ok(text.includes(metric), `${file} lacks "${metric}"`);
      assert.ok(text.includes('https://dora.dev/guides/dora-metrics/'), `${file} does not cite the guide`);
      assert.match(text, /2026-01-05/, `${file} does not date the guide`);
      assert.match(text, /accessed 2026-12-24/, `${file} does not date the reading`);
    }
  });
});
