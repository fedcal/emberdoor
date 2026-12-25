import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as kit from '../../../brand/source/palette.mjs';
import { BRAND, CUES, PALETTE } from '../../src/ui/palette.mjs';
import { ENVIRONMENTS, measure, STATES } from '../../scripts/check-palette.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const THEMES = ['light', 'dark', 'hc', 'hc-dark'];
const changed = (theme, roles) => ({ ...PALETTE, [theme]: { ...PALETTE[theme], ...roles } });
const failures = (rows) => rows.filter((r) => r.status === 'fail');

for (const theme of THEMES) {
  test(`${theme}: every pair is readable, and every two tones can be told apart in four visions`, () => {
    const report = measure(theme);
    assert.deepEqual(failures(report.contrast).map((r) => `${r.foreground} on ${r.background} ${r.ratio.toFixed(2)}`), []);
    assert.deepEqual(failures(report.separation).map((r) => `${r.states} ${r.vision} ${r.distance.toFixed(3)}`), []);
    assert.deepEqual([report.cues, report.unmeasured, report.code], [[], [], 0]);
    // Seven states and the accent, two by two, in four visions: nothing was left out.
    assert.equal(report.separation.length, 28 * 4);
  });
}

test('the measure fails when a text gets too pale', () => {
  const report = measure('light', changed('light', { 'text-muted': '#8b8f99' }));
  assert.equal(report.code, 1);
  assert.ok(failures(report.contrast).every((r) => r.foreground === 'text-muted'));
});

test('the measure fails when only a colour vision deficiency merges two states', () => {
  const report = measure('light', changed('light', { 'surface-success': '#5d7a1f', 'surface-danger': '#a8420f' }));
  const merged = failures(report.separation).filter((r) => r.states.join() === 'success,danger').map((r) => r.vision);
  assert.ok(merged.length > 0 && !merged.includes('typical'), merged.join());
});

test('the colours are those of the brand kit, and only the environments are decided here', () => {
  assert.equal(BRAND, kit.BRAND);
  for (const theme of THEMES) {
    const shared = (roles) => Object.fromEntries(Object.entries(roles).filter(([role]) => !role.includes('-env-')));
    assert.deepEqual(shared(PALETTE[theme]), shared(kit.PALETTE[theme]), theme);
  }
});

test('every theme has the same roles, and each is an opaque colour', () => {
  const roles = Object.keys(PALETTE.light).sort();
  for (const theme of THEMES) {
    assert.deepEqual(Object.keys(PALETTE[theme]).sort(), roles, theme);
    for (const [role, value] of Object.entries(PALETTE[theme])) assert.match(value, /^#[0-9a-f]{6}$/, `${theme} ${role}`);
  }
});

test('a role says what a colour is for, not what it looks like', () => {
  for (const role of Object.keys(PALETTE.light)) assert.doesNotMatch(role, /(?:^|-)(?:red|green|blue|amber|yellow|violet|purple|copper|slate|gr[ea]y|white|black|\d+)(?:-|$)/, role);
});

test('the copper is the one of the site', () => {
  const styles = at('../../../site/src/styles');
  const site = readdirSync(styles).filter((f) => f.endsWith('.css')).map((f) => readFileSync(path.join(styles, f), 'utf8')).join('\n');
  for (const step of [100, 300, 500, 600, 900, 950]) assert.ok(site.includes(BRAND[step]), `${step} ${BRAND[step]}`);
});

test('every tone has a cue that is not its colour', () => {
  assert.deepEqual(Object.keys(CUES).sort(), [...STATES, ...ENVIRONMENTS].sort());
  const seen = Object.values(CUES).map((c) => c.mark ?? c.steps);
  assert.equal(new Set(seen).size, seen.length);
});

test('an environment has no hue, and its bars say which one it is', () => {
  const spread = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return Math.max(...c) - Math.min(...c); };
  for (const theme of THEMES) for (const place of ENVIRONMENTS) for (const role of ['surface', 'text-on', 'border']) assert.ok(spread(PALETTE[theme][`${role}-${place}`]) <= 20, `${theme} ${role}-${place}`);
  assert.deepEqual(ENVIRONMENTS.map((place) => CUES[place].steps), [1, 2, 3]);
});

test('every role that a screen names exists', () => {
  const directory = at('../../src/ui/');
  const named = readdirSync(directory).filter((f) => f.endsWith('.jsx')).flatMap((f) => [...readFileSync(path.join(directory, f), 'utf8').matchAll(/'((?:surface|text|border|action|focus)-[a-z-]+)'/g)].map((m) => m[1]));
  assert.ok(named.length > 0);
  assert.deepEqual([...new Set(named)].filter((role) => !(role in PALETTE.light)), []);
});
