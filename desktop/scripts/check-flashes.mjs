#!/usr/bin/env node
/**
 * Measures the flashes of every movement of the figures (flash-room.mjs) in the real engine.
 *
 *   node scripts/check-flashes.mjs [light|dark|both] [scenario,…|all] [agent,…|all] [width] [scale] [file]
 *
 * "works" is measured for every agent, the other scenarios for one agent of each face and of each tool, unless agents are
 * named. The width is that of a figure: 200 px at a desk, 330 px in the portrait of an agent's page, and 660 px, that
 * portrait in a window at 200% zoom, the largest the app draws; also the desk at 200% and the portrait at the zooms
 * between (flash-room.mjs, DRAWN). With a `scale` under 1, such as 0.25, the figures and the field of view are drawn
 * that much smaller, many in a picture, to find the worst before they are measured at 1. With a `file` one line of JSON
 * is added to it for each figure. It exits 1 when more of a field of view flashes than WCAG allows. It takes minutes,
 * and a sweep of all agents hours: it is run when a movement changes.
 */
import { appendFileSync } from 'node:fs';
import { DRAWN, flashRoom, SCENARIOS } from './flash-room.mjs';

const [looks = 'both', wanted = 'all', only = 'all', width = '200', scale = '1', file] = process.argv.slice(2);
if (!Object.hasOwn(DRAWN, width)) throw new Error(`no figure is ${width} px wide: ${Object.keys(DRAWN).join(', ')}`);
const room = await flashRoom();
let failures = 0;
try {
  for (const look of looks === 'both' ? ['light', 'dark'] : [looks]) {
    for (const [scenario, , , isEvery] of SCENARIOS.filter(([name]) => wanted === 'all' || wanted.split(',').includes(name))) {
      const names = only === 'all' ? (isEvery ? room.every : room.few) : only.split(',');
      const { found, most } = await room.measure({ look, scenario, names, width: Number(width), scale: Number(scale) });
      const worst = found.toSorted((a, b) => b.field - a.field)[0];
      failures += worst.field > most ? 1 : 0;
      if (file) appendFileSync(file, found.map((one) => `${JSON.stringify({ look, width: Number(width), scale: Number(scale), scenario, agent: one.agent, field: one.field, most })}\n`).join(''));
      const highest = (key) => Math.max(...found.map((one) => one[key]));
      console.log(`${look} | ${width} px x ${scale} | ${scenario} | ${names.length} figures | most changes in a second ${highest('most')}, red ${highest('mostRed')} | ${worst.field} px in one field of ${most} allowed (${Math.round((worst.field / most) * 100)}%), ${worst.agent}`);
    }
  }
} finally {
  await room.close();
}
console.log(failures ? `FAIL: ${failures} scenarios flash more than three times in a second over too large an area` : 'PASS: no area that counts flashes more than three times in a second');
process.exit(failures ? 1 : 0);
