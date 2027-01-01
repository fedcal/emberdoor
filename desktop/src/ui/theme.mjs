/**
 * How everything looks, put together in one place from the tokens: colours (palette.mjs), surfaces and light
 * (aspect.mjs), sizes of controls and text (look.mjs), spaces that follow the width (layout.mjs). The components of
 * this folder use the names of `styles`; the screens use only the components. A new design changes the tokens, this
 * file and theme-styles.mjs, and no screen and no logic.
 */
import { StyleSheet } from 'react-native';
import { joinOnce } from '../core/part.mjs';
import { isMoving } from '../core/preferences.mjs';
import { FIELD, GLASS, LIGHTS, ON_FIELD, PATH, SHEET, SOLID } from './aspect.mjs';
import { MOST_BARS, standsUpright, widthClassOf } from './layout.mjs';
import { CONTROL, DENSITY, MENU, PRESS, TINT } from './look.mjs';
import { BRAND, CUES, PALETTE } from './palette.mjs';
import { controlStyles, differenceStyles, frameStyles, pathStyles, surfaceStyles, textStyles, waitStyles } from './theme-styles.mjs';

export { placeLight } from './aspect.mjs';
export { CUES, MOST_BARS, standsUpright };

/** Surfaces and light. The solid ones have the same names, so nothing changes place when they take over. */
function aspectOf(theme, solid) {
  const { edge, ...plain } = SOLID[theme];
  if (solid) return { ...plain, edge, menuEdge: edge, ...PATH[theme], glow: 'transparent', callGlow: 'transparent', ambient: 'transparent', calling: 'transparent' };
  return { ...plain, ...SHEET[theme], ...FIELD[theme], ...GLASS[theme], edge: theme.startsWith('hc') ? edge : 'transparent', menuEdge: edge, ...PATH[theme] };
}

function make({ theme, solid, density, widthClass }) {
  const roles = { ...PALETTE[theme], ...ON_FIELD[theme] };
  const aspect = aspectOf(theme, solid);
  const dark = theme.includes('dark');
  const given = { roles, aspect, dark, widthClass, density, pressed: PRESS[theme], mark: theme.startsWith('hc') ? roles['action-primary'] : BRAND[dark ? 400 : 500] };
  const styles = StyleSheet.create(joinOnce('style', [textStyles, surfaceStyles, controlStyles, pathStyles, waitStyles, differenceStyles, frameStyles].map((styles) => styles(given))));
  /** What the adapter of a platform needs for the page around the interface, and for the controls that are its own. */
  const surround = {
    base: aspect.base, ring: roles['focus-ring'], ringWidth: CONTROL.ring, ringGap: CONTROL.ringGap, tint: TINT[theme], over: PRESS[theme].plain.over, text: roles['text-default'], chosen: roles['surface-selected'], accent: roles['text-link'],
    menu: roles['surface-overlay'], field: roles['surface-raised'], wrong: roles['border-danger'], edge: roles['border-strong'], option: MENU.option, inset: MENU.inset, gap: MENU.gap, control: DENSITY[density].control,
  };
  const lights = LIGHTS.map((light) => ({ light, kind: light.colour, colour: aspect[light.colour] })).filter(({ colour }) => colour !== 'transparent');
  return Object.freeze({ theme, styles, surround, lights, widthClass, solid, glass: solid ? 0 : aspect.blur, colour: (role) => roles[role], edgeOfWait: aspect.call });
}

const made = new Map();
const kept = (given) => {
  const key = Object.values(given).join();
  if (!made.has(key)) made.set(key, make(given));
  return made.get(key);
};

/**
 * The look for a window. `dark` and `width` are what the window has now, `settings` what the person chose about the
 * app, `less` what they asked the system for: `{ contrast, transparency, motion }`. The solid look is the plain one,
 * with no light, no blur and no shadow of colour; `transparency: 'solid'` in the settings turns it on everywhere.
 */
export function lookFor({ dark, width, settings, less }) {
  const more = less.contrast || settings.contrast === 'more';
  const theme = more ? (dark ? 'hc-dark' : 'hc') : (dark ? 'dark' : 'light');
  const solid = more || less.transparency || settings.transparency === 'solid';
  const look = kept({ theme, solid, density: settings.density, widthClass: widthClassOf(width) });
  return { ...look, moves: isMoving(settings, less) };
}
