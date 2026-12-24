/**
 * The bold look: a field of light behind translucent sheets. The calm look is look.mjs alone.
 * Sheets need no blur, because only the field passes behind them and it is already soft. Blur stays on what
 * floats over content (GLASS), two layers at most. Themes for more contrast, and a person who asked for less
 * transparency, get solid sheets and no field. How to use it: docs/design/desktop-app.md.
 */
import { PALETTE } from './palette.mjs';
import { GLASS as CALM_GLASS } from './look.mjs';

const withOpacity = (hex, opacity) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${opacity})`;

/**
 * `base` is the page. `ambient` is always there. `calling` is copper and is lit only while something waits for
 * the person: the room itself says so. Each light is brightest at its centre and fades to nothing.
 */
const noField = (theme) => ({ base: PALETTE[theme]['surface-default'], ambient: 'transparent', calling: 'transparent' });
export const FIELD = Object.freeze({
  light: { base: '#e9edf4', ambient: 'rgba(120, 168, 224, 0.42)', calling: 'rgba(238, 142, 82, 0.4)' },
  dark: { base: '#0d0f13', ambient: 'rgba(74, 122, 184, 0.34)', calling: 'rgba(214, 104, 46, 0.4)' },
  hc: noField('hc'), 'hc-dark': noField('hc-dark'),
});

/** Roles that need more strength over the field than on a flat surface. In the bold look they take the place of the ones in PALETTE. */
const same = (theme) => Object.fromEntries(['text-muted', 'text-link', 'border-strong', 'border-selected', 'focus-ring'].map((role) => [role, PALETTE[theme][role]]));
export const ON_FIELD = Object.freeze({
  light: { 'text-muted': '#373b46', 'text-link': '#74300e', 'border-strong': '#666b77', 'border-selected': '#a8481c', 'focus-ring': '#8a3a12' },
  dark: { 'text-muted': '#d2d5dd', 'text-link': '#f7c9a6', 'border-strong': '#9ca1ad', 'border-selected': '#e0874f', 'focus-ring': '#f7c9a6' },
  hc: same('hc'), 'hc-dark': same('hc-dark'),
});

/** `sheet` is a card, `well` what lies lower inside it, `side` the navigation and the footer; `shine` is the lit upper edge. */
const solidSheet = (theme) => ({ sheet: PALETTE[theme]['surface-raised'], well: PALETTE[theme]['surface-default'], side: PALETTE[theme]['surface-sunken'], shine: 'transparent' });
export const SHEET = Object.freeze({
  light: { sheet: 'rgba(255, 255, 255, 0.68)', well: 'rgba(255, 255, 255, 0.5)', side: 'rgba(255, 255, 255, 0.42)', shine: 'rgba(255, 255, 255, 0.95)' },
  dark: { sheet: 'rgba(30, 33, 41, 0.6)', well: 'rgba(8, 9, 12, 0.42)', side: 'rgba(10, 11, 15, 0.5)', shine: 'rgba(255, 255, 255, 0.16)' },
  hc: solidSheet('hc'), 'hc-dark': solidSheet('hc-dark'),
});
/** What takes the place of a sheet for less transparency. */
export const SOLID_SHEET = Object.freeze(Object.fromEntries(Object.keys(PALETTE).map((theme) => [theme, Object.freeze(solidSheet(theme))])));

/** `bar` lets more through, so only `text-default` may stand on it. `menu` carries help text too. */
const boldGlass = (theme) => ({ bar: withOpacity(PALETTE[theme]['surface-raised'], 0.7), menu: withOpacity(PALETTE[theme]['surface-overlay'], 0.86), blur: 28 });
const calmGlass = (theme) => ({ bar: CALM_GLASS[theme].solid, menu: CALM_GLASS[theme].solid, blur: 0 });
export const BOLD_GLASS = Object.freeze(Object.fromEntries(Object.keys(PALETTE).map((theme) => [theme, Object.freeze(theme.startsWith('hc') ? calmGlass(theme) : boldGlass(theme))])));

/** The path of a release. What is done is lit, what waits for the person is copper, what has not begun is an unlit track. */
export const PATH = Object.freeze({
  light: { lit: '#33507a', glow: 'rgba(70, 112, 168, 0.45)', track: '#565b67', call: PALETTE.light['action-primary'], callGlow: 'rgba(168, 72, 28, 0.5)' },
  dark: { lit: '#c9dcf7', glow: 'rgba(128, 176, 240, 0.6)', track: '#9ca1ad', call: PALETTE.dark['action-primary'], callGlow: 'rgba(240, 150, 90, 0.65)' },
  hc: { lit: PALETTE.hc['text-default'], glow: 'transparent', track: PALETTE.hc['border-strong'], call: PALETTE.hc['action-primary'], callGlow: 'transparent' },
  'hc-dark': { lit: PALETTE['hc-dark']['text-default'], glow: 'transparent', track: PALETTE['hc-dark']['border-strong'], call: PALETTE['hc-dark']['action-primary'], callGlow: 'transparent' },
});
export const PATH_SIZE = Object.freeze({ line: 5, node: 48, main: 60 });

/** Larger and lighter titles; the text people read keeps the sizes of TYPE. */
export const BOLD_TYPE = Object.freeze({
  display: { size: 56, line: 60, weight: '300' }, title: { size: 38, line: 44, weight: '400' }, lead: { size: 28, line: 36, weight: '500' }, figure: { size: 52, line: 56, weight: '300' },
});
/** Spaces of a screen are multiplied by this. Controls and rows are not. */
export const AIR = 1.3;
/** One entrance when a page opens: each sheet starts `step` after the one before, `most` sheets at most. Then nothing moves by itself. */
export const ENTRANCE = Object.freeze({ rise: 14, time: 420, step: 55, most: 6, light: 900 });
