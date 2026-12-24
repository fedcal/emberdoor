import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTROL, DENSITY, ELEVATION, FEEDBACK, FOOTER, GLASS, LIGHT, MENU, MOST_BLURRED_LAYERS, MOTION, NO_MOTION, ON_GLASS, RADIUS, SPACE, TARGET, TINT, TYPE } from '../../src/ui/look.mjs';
import { PALETTE } from '../../src/ui/palette.mjs';
import { worstRatio } from '../../../plugins/foundry-dev/skills/apply-visual-style/scripts/check-glass.mjs';
import { composite, contrastRatio, parseCssColor } from '../../../plugins/foundry-dev/skills/design-tokens/scripts/check-token-contrast.mjs';

const THEMES = Object.keys(PALETTE);
const BLACK_AND_WHITE = [[0, 0, 0], [255, 255, 255]];
const rgb = (value) => parseCssColor(value).rgb;
const worst = (theme, fill, role) => worstRatio(rgb(fill), parseCssColor(fill).alpha, rgb(PALETTE[theme][role]), BLACK_AND_WHITE);

test('what may stand on glass is readable whatever is behind it, and on the solid version', () => {
  for (const theme of THEMES) for (const surface of ['fill', 'solid']) {
    const more = theme.startsWith('hc');
    for (const role of ON_GLASS.text) assert.ok(worst(theme, GLASS[theme][surface], role) >= (more ? 7 : 4.5), `${theme} ${surface} ${role}`);
    for (const role of ON_GLASS.edge) assert.ok(worst(theme, GLASS[theme][surface], role) >= (more ? 4.5 : 3), `${theme} ${surface} ${role}`);
  }
});

test('the measure fails for a glass that is too thin, and for a link on glass', () => {
  assert.ok(worst('light', 'rgba(255, 255, 255, 0.6)', 'text-muted') < 4.5);
  assert.ok(worst('light', GLASS.light.fill, 'text-link') < 4.5);
});

test('with more contrast there is no glass and no light', () => {
  for (const theme of ['hc', 'hc-dark']) {
    assert.deepEqual([GLASS[theme].blur, LIGHT[theme], parseCssColor(GLASS[theme].fill).alpha], [0, 'transparent', 1]);
  }
  for (const theme of THEMES) assert.equal(parseCssColor(GLASS[theme].solid).alpha, 1);
  assert.ok(MOST_BLURRED_LAYERS <= 2);
});

test('text over the copper light stays readable where the light is strongest', () => {
  for (const theme of ['light', 'dark']) {
    const { rgb: tint, alpha } = parseCssColor(LIGHT[theme]);
    const lit = composite(tint, alpha, rgb(PALETTE[theme]['surface-default']));
    for (const role of ['text-default', 'text-muted']) assert.ok(contrastRatio(rgb(PALETTE[theme][role]), lit) >= 4.5, `${theme} ${role}`);
  }
});

test('nothing moves on its own for more than five seconds, and nothing moves when asked', () => {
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
