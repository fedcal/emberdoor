/**
 * The worst known cases of flashing (WCAG 2.3.1) in the real engine, held to 80% of what is allowed: the walk in and the
 * walk out, of the agents that the sweep of all of them found highest (scripts/check-flashes.mjs), in the largest
 * portrait the app draws, and at the last zoom before the walks become gentle. Drawn at a quarter of the size, with a
 * field as much smaller, which reads within a few hundredths of the whole.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { flashRoom } from '../../scripts/flash-room.mjs';

const WORST = ['fundraising-strategist', 'personal-brand-strategist', 'performance-engineer', 'mlops-engineer'];
const MARGIN = 0.8;
let room;
before(async () => { room = await flashRoom(); });
after(() => room?.close());

for (const [width, zoom] of [[660, '200%'], [495, '150%']]) {
  for (const look of ['light', 'dark']) {
    test(`the walks stay under the margin at ${zoom} zoom, ${look}`, async () => {
      for (const scenario of ['arrives and works', 'leaves']) {
        const { found, most } = await room.measure({ look, scenario, names: WORST, width, scale: 0.25 });
        const over = found.filter(({ field }) => field > most * MARGIN).map(({ agent, field }) => `${agent} ${field} of ${most}`);
        assert.deepEqual(over, [], scenario);
      }
    });
  }
}
