#!/usr/bin/env node
/**
 * Start the browser once before the unit tests of validate.yml, and say how long it took:
 *   node scripts/warm-browser.mjs
 * The first start of a browser on a machine reads hundreds of MiB from its disk. Measured on 2027-01-02 with
 * Chromium in a container whose disk gave 15 MB/s: 24 s, against 0.4 s for the next one, and three at once took
 * as long as one. On a new runner the first tests that start a browser stood in that time with the limit the
 * product gives a start (30 s), which stays as it is: this step pays it, once, outside the tests.
 * The second start is timed only to be read beside the first.
 * Exit 0: started, or there is no browser on this machine (its tests are skipped). Exit 2: it did not start.
 */
import process from 'node:process';
import { findBrowser, launch } from '../plugins/emberdoor-dev/skills/check-rendered-page/scripts/browser.mjs';
import { startedDirectly } from '../plugins/emberdoor-dev/lib/entry.mjs';

/** A ceiling for a browser that never answers, not a target. */
export const FIRST_START_MS = 180_000;

async function timed(found, timeoutMs) {
  const from = Date.now();
  const browser = await launch(found, { timeoutMs });
  const ms = Date.now() - from;
  await browser.close();
  return ms;
}

/** `{ code, text }`. */
export async function warm({ found = findBrowser(), timeoutMs = FIRST_START_MS } = {}) {
  if (found.error) return { code: 0, text: `nothing to start: ${found.error}` };
  try {
    const first = await timed(found, timeoutMs);
    const second = await timed(found, timeoutMs);
    return { code: 0, text: `first start: ${first} ms; second start: ${second} ms` };
  } catch (e) {
    return { code: 2, text: `could not measure: ${e.message}` };
  }
}

if (startedDirectly(import.meta.url)) {
  const { code, text } = await warm();
  process.stdout.write(`${text}\n`);
  process.exitCode = code;
}
