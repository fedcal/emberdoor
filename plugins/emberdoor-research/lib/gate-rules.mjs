/**
 * What the write gate of the kernel plugin judges a path with. A script that writes a file is not seen by that gate,
 * so it asks here, and uses the gate's own rule instead of a copy. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { kernelPlaces } from './kernel.mjs';

const GATE = { 'emberdoor.mjs': ['gatePolicy', 'policyOverride'], 'write-rules.mjs': ['protectedGlob', 'writeNames', 'isAlwaysAsked'] };

/** The rule for protected paths, for a script that writes a file the gate cannot see. */
export async function gateRules(opts = {}) {
  const lib = kernelPlaces(opts).find((dir) => fs.existsSync(path.join(dir, 'write-rules.mjs')));
  if (!lib) return { error: `the plugin emberdoor-core was not found: install and enable it, then try again` };
  const out = {};
  for (const [file, names] of Object.entries(GATE)) {
    let mod;
    try { mod = await import(pathToFileURL(path.join(lib, file)).href); } catch { return { error: `emberdoor-core cannot be used (${file}): update it` }; }
    if (names.some((n) => typeof mod[n] !== 'function')) return { error: `emberdoor-core is too old for this check: update it` };
    for (const n of names) out[n] = mod[n];
  }
  return out;
}
