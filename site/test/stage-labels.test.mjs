// No name in the picture of the home page covers another one, and none in its list lies over its status (#446). The first tests need no build; the last one
// measures the built page in a Chromium browser already installed (cd site && npm run build).
// Run: node --test site/test/stage-labels.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { findBrowser } from '../../plugins/emberdoor-dev/skills/check-rendered-page/scripts/browser.mjs';
import { measurePages } from '../scripts/lib/measure-pages.mjs';
import { archPlaces, meet, NARROWEST, spread } from '../src/lib/arch-places.mjs';

const site = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { groups, plugins } = JSON.parse(fs.readFileSync(path.join(site, 'src', 'data', 'departments.json'), 'utf8'));
const dist = process.env.EMBERDOOR_SITE_DIST ?? path.join(site, 'dist');
const browser = findBrowser();
const built = fs.existsSync(path.join(dist, 'en', 'index.html'));
// In CI a missing build or browser is a failure; on a machine without them the test says it did not run.
const skip = !process.env.CI && (browser.error ?? (!built && 'the site is not built'));

const meeting = (places) => places.flatMap((a, i) => places.slice(i + 1).filter((b) => meet(a, b)).map((b) => `${a.name} and ${b.name}`));

test('every department has one place, and no two names meet in the narrowest picture', () => {
  const places = archPlaces(groups).flatMap((arch) => arch.places);
  assert.deepEqual(places.map((p) => p.name).sort(), Object.keys(plugins).filter((p) => p !== 'core').sort());
  assert.deepEqual(meeting(places), []);
});

test('names that meet are seen, and an arch that is too short is an error, not a heap', () => {
  assert.deepEqual(meeting([{ name: 'service', x: 300, y: 80 }, { name: 'platforms', x: 340, y: 86 }]), ['service and platforms']);
  assert.throws(() => spread(Array.from({ length: 40 }, (_, i) => `plugin${i}`), 250), /too short for 40 names/);
});

test('the styles change at the width that the places are made for', () => {
  assert.match(fs.readFileSync(path.join(site, 'src', 'styles', 'home.css'), 'utf8'), new RegExp(`@container stage \\(width < ${NARROWEST}px\\)`));
});

test('on the built page no name covers another or lies over its status, at seven widths', { skip, timeout: 120_000 }, async () => {
  assert.ok(built, 'the build is missing: build the site first');
  assert.ok(!browser.error, browser.error);
  const rows = await measurePages(dist, browser, ['/en/', '/it/'], [320, 390, 700, 820, 1024, 1280, 1440]);
  assert.ok(rows.every((r) => r.names === Object.keys(plugins).length - 1), 'the names of the picture were not found');
  assert.deepEqual(rows.flatMap((r) => r.meeting.map((pair) => `${r.page} at ${r.width}: ${pair}`)), []);
  assert.deepEqual(rows.filter((r) => r.overflow > 0).map((r) => `${r.page} at ${r.width}: ${r.overflow} px wider than the window`), []);
});
