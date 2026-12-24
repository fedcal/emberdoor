import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, BOLD_GLASS, BOLD_TYPE, ENTRANCE, FIELD, ON_FIELD, PATH, PATH_SIZE, SHEET, SOLID_SHEET } from '../../src/ui/aspect.mjs';
import { TARGET, TINT } from '../../src/ui/look.mjs';
import { PALETTE } from '../../src/ui/palette.mjs';
import { STATES } from '../../scripts/check-palette.mjs';
import { worstRatio } from '../../../plugins/foundry-dev/skills/apply-visual-style/scripts/check-glass.mjs';
import { composite, contrastRatio, parseCssColor } from '../../../plugins/foundry-dev/skills/design-tokens/scripts/check-token-contrast.mjs';

const THEMES = Object.keys(PALETTE);
const EXTREMES = [[0, 0, 0], [255, 255, 255]];
const parse = (value) => (value === 'transparent' ? { rgb: [0, 0, 0], alpha: 0 } : parseCssColor(value));
const over = (value, under) => { const { rgb, alpha } = parse(value); return composite(rgb, alpha, under); };
const rgb = (value) => parse(value).rgb;

/** Every backdrop the field can make: each light on or off, at its brightest point, alone and one over the other. */
function backdrops(theme) {
  const { base, ambient, calling } = FIELD[theme];
  const lights = [[], [ambient], [calling], [ambient, calling], [calling, ambient]];
  return lights.map((list) => list.reduce((under, light) => over(light, under), rgb(base)));
}
const limits = (theme) => (theme.startsWith('hc') ? { text: 7, edge: 4.5 } : { text: 4.5, edge: 3 });
const colour = (theme, role) => rgb(ON_FIELD[theme][role] ?? PALETTE[theme][role]);
const least = (theme, role, grounds) => Math.min(...grounds.map((ground) => contrastRatio(colour(theme, role), ground)));

for (const theme of THEMES) {
  const field = backdrops(theme);
  const sheets = field.map((under) => over(SHEET[theme].sheet, under));
  const grounds = { page: field, sheet: sheets, well: sheets.map((under) => over(SHEET[theme].well, under)), side: field.map((under) => over(SHEET[theme].side, under)) };

  test(`${theme}: what is written on the field, a sheet, a well or the side is readable where the light is strongest`, () => {
    for (const [place, list] of Object.entries(grounds)) {
      for (const role of ['text-default', 'text-muted']) assert.ok(least(theme, role, list) >= limits(theme).text, `${place} ${role} ${least(theme, role, list).toFixed(2)}`);
    }
    for (const place of ['page', 'sheet', 'well']) assert.ok(least(theme, 'text-link', grounds[place]) >= 4.5, `${place} link ${least(theme, 'text-link', grounds[place]).toFixed(2)}`);
    // The word of a state may be written on a sheet; its tint and its mark are solid and are measured with the palette.
    for (const state of STATES) assert.ok(least(theme, `text-${state}`, grounds.sheet) >= 4.5, `sheet text-${state} ${least(theme, `text-${state}`, grounds.sheet).toFixed(2)}`);
    for (const role of ['border-strong', 'focus-ring', 'border-selected']) assert.ok(least(theme, role, grounds.sheet) >= 3, `${role} ${least(theme, role, grounds.sheet).toFixed(2)}`);
  });

  test(`${theme}: the path is seen on a sheet and on the field`, () => {
    for (const part of ['lit', 'track', 'call']) for (const ground of [...grounds.sheet, ...grounds.page]) assert.ok(contrastRatio(rgb(PATH[theme][part]), ground) >= 3, `${part} ${contrastRatio(rgb(PATH[theme][part]), ground).toFixed(2)}`);
  });

  test(`${theme}: glass is readable over anything`, () => {
    const worst = (fill, role) => worstRatio(rgb(fill), parse(fill).alpha, colour(theme, role), EXTREMES);
    assert.ok(worst(BOLD_GLASS[theme].bar, 'text-default') >= 4.5);
    for (const role of ['text-default', 'text-muted']) {
      assert.ok(worst(BOLD_GLASS[theme].menu, role) >= 4.5, role);
      for (const under of EXTREMES) assert.ok(contrastRatio(colour(theme, role), over(TINT[theme], over(BOLD_GLASS[theme].menu, under))) >= 4.5, `${role} on the tint`);
    }
  });
}

test('roles made stronger for the field are roles of the palette', () => {
  for (const theme of THEMES) for (const role of Object.keys(ON_FIELD[theme])) assert.ok(role in PALETTE[theme], role);
});

test('the measure fails for help text on the thin glass of the bar', () => {
  assert.ok(worstRatio(rgb(BOLD_GLASS.dark.bar), 0.7, rgb(PALETTE.dark['text-muted']), EXTREMES) < 4.5);
});

test('for more contrast or less transparency there is no field, no glow, no blur and every sheet is opaque', () => {
  for (const theme of ['hc', 'hc-dark']) {
    assert.deepEqual([FIELD[theme].ambient, FIELD[theme].calling, PATH[theme].glow, PATH[theme].callGlow, BOLD_GLASS[theme].blur], ['transparent', 'transparent', 'transparent', 'transparent', 0]);
    assert.deepEqual(SHEET[theme], SOLID_SHEET[theme]);
  }
  for (const theme of THEMES) for (const part of ['sheet', 'well', 'side']) assert.equal(parse(SOLID_SHEET[theme][part]).alpha, 1);
});

test('the entrance ends within a second, and what is pressed stays large enough', () => {
  assert.ok(ENTRANCE.time + ENTRANCE.step * ENTRANCE.most <= 1000 && ENTRANCE.light <= 1000);
  assert.ok(PATH_SIZE.node >= TARGET.main && AIR >= 1 && BOLD_TYPE.display.size > BOLD_TYPE.title.size);
});
