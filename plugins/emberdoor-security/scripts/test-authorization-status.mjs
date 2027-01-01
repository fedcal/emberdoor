#!/usr/bin/env node
/**
 * test-authorization-status: is the gate of active tests on, and which written permission is open now?
 *
 *   node test-authorization-status.mjs [--root <dir>] [--json]
 *
 * EXIT CODES: 0 the gate is on · 1 the gate is off, with the reason and how many runs it let through · 2 could not tell.
 */
import { options, plain, rootOf } from '../lib/cli.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel } from '../lib/kernel.mjs';
import { printJson } from '../lib/printable.mjs';

export async function run(argv, { now = new Date(), out = console.log, env = process.env } = {}) {
  const args = options(argv, { usage: 'usage: test-authorization-status.mjs [--root <dir>] [--json]' });
  const root = args.error ? args : rootOf(args);
  const kernel = root.error ? root : await loadKernel({ env });
  if (kernel.error) { out(`could not measure: ${plain(kernel.error)}`); return 2; }
  const { lines, disabled } = kernel.gateStatus(root.dir, now);
  const code = disabled ? 1 : 0;
  out(args.json ? printJson({ code, lines }) : [...(disabled ? [] : ['test-authorization gate on']), ...lines].map(plain).join('\n'));
  return code;
}

if (startedDirectly(import.meta.url)) {
  process.exitCode = await run(process.argv.slice(2)).catch((e) => { console.log(`could not measure: ${plain(e.message)}`); return 2; });
}
