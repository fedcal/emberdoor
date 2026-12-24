/**
 * What the app is made of: a field of light behind translucent sheets, glass on what floats, a lit path.
 *
 * Sheets need no blur, because only the field passes behind them and it is already soft. Blur stays on what
 * floats over content, two layers at most. `SOLID` takes the place of field, sheets and glass for less
 * transparency, for more contrast and on a slow computer; nothing changes place. How: docs/design/desktop-app.md.
 */
import { PALETTE } from './palette.mjs';

const THEMES = Object.keys(PALETTE);
const isMore = (theme) => theme.startsWith('hc');
const forThemes = (make) => Object.freeze(Object.fromEntries(THEMES.map((theme) => [theme, Object.freeze(make(theme))])));
const withOpacity = (hex, opacity) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${opacity})`;

/** Every surface without light behind it. `base` is the page, `bar` and `menu` what floats. */
export const SOLID = forThemes((theme) => ({
  base: PALETTE[theme]['surface-default'], sheet: PALETTE[theme]['surface-raised'], well: PALETTE[theme]['surface-default'], side: PALETTE[theme]['surface-sunken'],
  bar: PALETTE[theme]['surface-overlay'], menu: PALETTE[theme]['surface-overlay'], blur: 0, shine: 'transparent',
  edge: PALETTE[theme][isMore(theme) ? 'border-strong' : 'border-default'],
}));

/**
 * `ambient` is always there. `calling` is copper and is lit only while something waits for the person: the
 * room itself says so. Each light is brightest at its centre and fades to nothing.
 */
const noField = (theme) => ({ base: SOLID[theme].base, ambient: 'transparent', calling: 'transparent' });
export const FIELD = Object.freeze({
  light: { base: '#e9edf4', ambient: 'rgba(120, 168, 224, 0.42)', calling: 'rgba(238, 142, 82, 0.4)' },
  dark: { base: '#0d0f13', ambient: 'rgba(74, 122, 184, 0.34)', calling: 'rgba(214, 104, 46, 0.4)' },
  hc: noField('hc'), 'hc-dark': noField('hc-dark'),
});
/** Where the lights are, as parts of the window: `x` and `y` are the centre. So the field fills any screen. */
export const LIGHTS = Object.freeze([
  { colour: 'ambient', x: 0.8, y: 0.08, width: 0.76, height: 1.04 },
  { colour: 'ambient', x: 0.1, y: 0.98, width: 0.62, height: 0.88 },
  { colour: 'calling', x: 0.48, y: 0.33, width: 0.8, height: 0.95 },
]);
export const placeLight = ({ x, y, width, height }, size) => ({
  left: Math.round(size.width * (x - width / 2)), top: Math.round(size.height * (y - height / 2)), width: Math.round(size.width * width), height: Math.round(size.height * height),
});

/** Roles that need more strength over the field than on a flat surface. They take the place of the ones in PALETTE. */
const same = (theme) => Object.fromEntries(['text-muted', 'text-link', 'border-strong', 'border-selected', 'focus-ring'].map((role) => [role, PALETTE[theme][role]]));
export const ON_FIELD = Object.freeze({
  light: { 'text-muted': '#373b46', 'text-link': '#74300e', 'border-strong': '#666b77', 'border-selected': '#a8481c', 'focus-ring': '#8a3a12' },
  dark: { 'text-muted': '#d2d5dd', 'text-link': '#f7c9a6', 'border-strong': '#9ca1ad', 'border-selected': '#e0874f', 'focus-ring': '#f7c9a6' },
  hc: same('hc'), 'hc-dark': same('hc-dark'),
});

/** `sheet` is a card, `well` what lies lower inside it, `side` the navigation and the footer; `shine` is the lit upper edge. */
const solidSheet = (theme) => { const { sheet, well, side, shine } = SOLID[theme]; return { sheet, well, side, shine }; };
export const SHEET = Object.freeze({
  light: { sheet: 'rgba(255, 255, 255, 0.68)', well: 'rgba(255, 255, 255, 0.5)', side: 'rgba(255, 255, 255, 0.42)', shine: 'rgba(255, 255, 255, 0.95)' },
  dark: { sheet: 'rgba(30, 33, 41, 0.6)', well: 'rgba(8, 9, 12, 0.42)', side: 'rgba(10, 11, 15, 0.5)', shine: 'rgba(255, 255, 255, 0.16)' },
  hc: solidSheet('hc'), 'hc-dark': solidSheet('hc-dark'),
});

/** For what floats over content that moves. `bar` lets more through than `menu`: see ON_GLASS. */
export const GLASS = forThemes((theme) => {
  const { bar, menu, blur, edge } = SOLID[theme];
  return isMore(theme) ? { bar, menu, blur, edge } : { bar: withOpacity(PALETTE[theme]['surface-raised'], 0.7), menu: withOpacity(PALETTE[theme]['surface-overlay'], 0.86), blur: 28, edge };
});
/** What may be written straight on each glass. Links, controls and states bring their own solid surface. */
export const ON_GLASS = Object.freeze({ bar: ['text-default'], menu: ['text-default', 'text-muted'] });
/** Blurred layers on the screen at the same time: the top bar and one of menu, panel, search or dialog. */
export const MOST_BLURRED_LAYERS = 2;

/** The path of a release. What is done is lit, what waits for the person is copper, what has not begun is an unlit track. */
const morePath = (theme) => ({ lit: PALETTE[theme]['text-default'], glow: 'transparent', track: PALETTE[theme]['border-strong'], call: PALETTE[theme]['action-primary'], callGlow: 'transparent' });
export const PATH = Object.freeze({
  light: { lit: '#33507a', glow: 'rgba(70, 112, 168, 0.45)', track: '#565b67', call: PALETTE.light['action-primary'], callGlow: 'rgba(168, 72, 28, 0.5)' },
  dark: { lit: '#c9dcf7', glow: 'rgba(128, 176, 240, 0.6)', track: '#9ca1ad', call: PALETTE.dark['action-primary'], callGlow: 'rgba(240, 150, 90, 0.65)' },
  hc: morePath('hc'), 'hc-dark': morePath('hc-dark'),
});
export const PATH_SIZE = Object.freeze({ line: 5, node: 48, main: 60 });

/** One entrance when a page opens: each sheet starts `step` after the one before, `most` sheets at most. Then nothing moves by itself. */
export const ENTRANCE = Object.freeze({ rise: 14, time: 420, step: 55, most: 6, light: 900 });
