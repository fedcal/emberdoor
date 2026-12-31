/** A run of scripts/install.mjs that ended otherwise than expected must say why: its output goes in the failure. */
import assert from 'node:assert/strict';

export function ended(r, expected = 0) {
  assert.equal(r.status, expected, `the installer ended with ${r.status ?? r.signal}, not ${expected}\n--- stdout\n${r.stdout}\n--- stderr\n${r.stderr}${r.error ? `\n--- ${r.error.message}` : ''}`);
  return r;
}
