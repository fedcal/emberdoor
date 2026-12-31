// The built pages stay readable (#313): no line of body text over 80 characters, one size in the footer or
// two clearly apart, no sideways scroll on the home page. Needs the build (cd site && npm run build) and a Chromium browser already installed.
// Run: node --test site/test/reading.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { findBrowser } from '../../plugins/emberdoor-dev/skills/check-rendered-page/scripts/browser.mjs';
import { measurePages } from '../scripts/lib/measure-pages.mjs';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const browser = findBrowser();
const built = fs.existsSync(path.join(dist, 'en', 'index.html'));
// In CI a missing build or browser is a failure; on a machine without them the test says it did not run.
const skip = !process.env.CI && (browser.error ?? (!built && 'the site is not built'));

// One page or more of each kind of text: the home page, asides, tabs, lists, a plugin page's lead.
const PAGES = ['', 'start/quickstart/', 'start/installation/', 'start/limits/', 'concepts/architecture/', 'concepts/orchestration/', 'how-to/override-a-gate/', 'plugins/sales/', 'project/changelog/', 'project/mission/']
  .flatMap((page) => [`/en/${page}`, `/it/${page}`]);
const READABLE = 80;
// Two sizes in the footer read as two levels from a ratio of 1.2.
const APART = 1.2;

test('body lines stay within 80 characters and the footer sizes are not nearly the same', { skip, timeout: 120_000 }, async () => {
  assert.ok(built, 'site/dist is missing: build the site first');
  assert.ok(!browser.error, browser.error);
  const rows = await measurePages(dist, browser, PAGES, [390, 820, 1440]);
  assert.equal(rows.length, PAGES.length * 3);
  assert.ok(rows.every((r) => r.longest > 20 && r.footerSizes.length), 'a page was read as empty');
  assert.deepEqual(rows.flatMap((r) => r.long.map((l) => `${r.page} at ${r.width}: ${l.length} in ${l.path}: ${l.text}`)), []);
  const near = rows.filter((r) => r.footerSizes.some((size, i) => i && size / r.footerSizes[i - 1] < APART));
  assert.deepEqual(near.map((r) => `${r.page} at ${r.width}: ${r.footerSizes.join(' and ')} px`), []);
});

test('the home page does not scroll sideways at 320 px (WCAG 2.2 SC 1.4.10)', { skip, timeout: 60_000 }, async () => {
  assert.ok(built, 'site/dist is missing: build the site first');
  assert.ok(!browser.error, browser.error);
  const rows = await measurePages(dist, browser, ['/en/', '/it/'], [320]);
  assert.deepEqual(rows.map((r) => `${r.page}: ${r.overflow}`), ['/en/: 0', '/it/: 0']);
});
