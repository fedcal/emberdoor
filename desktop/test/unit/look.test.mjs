import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTROL, DENSITY, ELEVATION, FEEDBACK, FOOTER, MENU, MOTION, NO_MOTION, RADIUS, SPACE, TARGET, TINT, TYPE } from '../../src/ui/look.mjs';
import { PALETTE } from '../../src/ui/palette.mjs';
import { composite, contrastRatio, parseCssColor } from '../../../plugins/emberdoor-dev/skills/design-tokens/scripts/check-token-contrast.mjs';

const THEMES = Object.keys(PALETTE);
const rgb = (value) => parseCssColor(value).rgb;

test('nothing moves on its own for more than five seconds but the bar of a loading, and nothing moves when asked', () => {
  assert.ok(MOTION.pulse * MOTION.pulses < 5000);
  assert.deepEqual(Object.values(NO_MOTION).filter((v) => typeof v === 'number' && v !== 0), []);
  assert.deepEqual(Object.keys(NO_MOTION), Object.keys(MOTION));
});

test('sizes are ones a person can read and press', () => {
  assert.ok(TARGET.main >= 44 && TARGET.least >= 24);
  for (const [name, { size, line }] of Object.entries(TYPE)) assert.ok(size >= 14 && line >= size, name);
  for (const scale of [RADIUS, SPACE]) { const steps = Object.values(scale); assert.deepEqual(steps, [...steps].sort((a, b) => a - b)); }
  for (const [name, { control }] of Object.entries(DENSITY)) assert.ok(control >= TARGET.least, name);
  assert.equal(DENSITY.comfortable.control, TARGET.main);
  assert.ok(CONTROL.ring >= 2 && MENU.least >= TARGET.main && MENU.most > MENU.least);
  assert.ok(FEEDBACK.answer <= 100 && FEEDBACK.wait < FEEDBACK.explain && MOTION.quick <= FEEDBACK.wait);
  assert.equal(ELEVATION.flat.opacity, 0);
});

test('texts of a menu reach 4.5 and its check mark, drawn in the link colour, 3 on every row', () => {
  for (const theme of THEMES) {
    const colours = PALETTE[theme];
    const tint = parseCssColor(TINT[theme]);
    const tinted = (role) => composite(tint.rgb, tint.alpha, rgb(colours[role]));
    const rows = [tinted('surface-overlay'), tinted('surface-selected'), rgb(colours['surface-overlay']), rgb(colours['surface-selected'])];
    for (const row of rows) for (const [role, least] of [['text-default', 4.5], ['text-muted', 4.5], ['text-link', 3]]) assert.ok(contrastRatio(rgb(colours[role]), row) >= least, `${theme} ${role} ${contrastRatio(rgb(colours[role]), row)}`);
  }
  assert.ok(MENU.option >= 36 && FOOTER.height >= TARGET.least);
});
