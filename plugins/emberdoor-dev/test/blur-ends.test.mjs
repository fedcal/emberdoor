/** A page that never finishes loading: the program says so and ends, soon after its limit (#449). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { html, skip } from './animation-helpers.mjs';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'apply-visual-style', 'scripts', 'measure-blur.mjs');

test('a page whose frame never ends exits 2 on its own, without waiting out the load', { skip, timeout: 90_000 }, () => {
  const file = html('<p>x</p><iframe srcdoc="<script>for(;;){}</script>"></iframe>');
  const began = Date.now();
  const r = spawnSync(process.execPath, [SCRIPT, file, '--timeout', '5'], { encoding: 'utf8', timeout: 80_000 });
  const seconds = (Date.now() - began) / 1000;
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /the 5 s limit was reached/);
  // The load alone is waited for 30 s: a program still there after 20 was kept by something it left behind.
  assert.ok(seconds < 20, `${seconds} s`);
});
