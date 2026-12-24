/**
 * Where things go and how much air they have, by the width the app has after the zoom. Plain numbers for
 * React Native, in density-independent units. How to use it: docs/design/desktop-app.md.
 */
import { DENSITY } from './look.mjs';

/** The least width of each class. A window 960 wide at 200% has 480 to use, and is `narrow`. */
export const WIDTHS = Object.freeze({ narrow: 0, medium: 640, wide: 1200, widest: 1600 });
export const widthClassOf = (width) => Object.keys(WIDTHS).findLast((name) => width >= WIDTHS[name]) ?? 'narrow';
/** Under this height the top bar moves away with the page, so that it does not take a fifth of it. */
export const SHORT = 520;

/**
 * `page` is the margin of the page, `gap` the space between panels, `card` the space inside a card, `section`
 * the space between the parts of a page. The first and last class are the lower and upper limit.
 */
export const SPACING = Object.freeze({
  narrow: { page: 12, gap: 12, card: 16, section: 16 }, medium: { page: 20, gap: 16, card: 20, section: 20 },
  wide: { page: 28, gap: 22, card: 26, section: 28 }, widest: { page: 40, gap: 28, card: 32, section: 36 },
});
const LEAST_SPACE = 8;
const even = (value) => Math.max(LEAST_SPACE, Math.round(value / 2) * 2);
/** The spaces for a class and a density: `spacing('medium', 'compact')`. */
export const spacing = (widthClass, density) => Object.fromEntries(Object.entries(SPACING[widthClass]).map(([name, value]) => [name, even(value * DENSITY[density].space)]));

/** Titles follow the class. The text people read does not: its sizes are in TYPE. */
const titles = (display, title, lead, figure) => ({
  display: { size: display, line: Math.round(display * 1.1), weight: '300' }, title: { size: title, line: Math.round(title * 1.18), weight: '400' },
  lead: { size: lead, line: Math.round(lead * 1.28), weight: '500' }, figure: { size: figure, line: Math.round(figure * 1.1), weight: '300' },
});
export const TITLES = Object.freeze({ narrow: titles(32, 28, 22, 36), medium: titles(44, 32, 24, 40), wide: titles(56, 38, 28, 52), widest: titles(64, 42, 30, 56) });

/**
 * The navigation: behind a button, a column of icons with their word below, or a full column. The middle one has room for
 * the longest word, "Configurazione", beside a scroll bar that takes 15.
 */
export const MENU_WIDTH = Object.freeze({ narrow: 0, medium: 128, wide: 252, widest: 264 });
/** The twelve columns: how many each kind of panel takes. At `widest` a third panel stands beside the first two. */
export const SPANS = Object.freeze({
  narrow: { main: 12, side: 12, third: 12, half: 12 }, medium: { main: 12, side: 6, third: 12, half: 12 },
  wide: { main: 8, side: 4, third: 12, half: 6 }, widest: { main: 6, side: 3, third: 3, half: 4 },
});

/** The longest line of text, and the widest form or card with a single choice, whatever the window. */
export const MOST = Object.freeze({ text: 640, detail: 560, form: 640, choice: 720 });
/** The least width of a card with a cycle line: as many stand side by side as there is room for. */
export const CYCLE_CARD = 640;
/** The least width of one step. When a line has less it stands upright, one step under the other. */
export const LEAST_STEP = 92;
export const standsUpright = (width, steps) => width / steps < LEAST_STEP;
/** The longest row of environments drawn in bars. Nobody counts more at a glance, and they would leave the card: then it is written. */
export const MOST_BARS = 8;

/** What the buttons of a macOS window cover when the app hides the title bar. In full screen there are none. */
const WINDOW_BUTTONS = Object.freeze({ width: 78, height: 30 });
const NO_BUTTONS = Object.freeze({ width: 0, height: 0 });
export const windowButtons = ({ macOS, titleBarHidden, fullScreen }) => (macOS && titleBarHidden && !fullScreen ? WINDOW_BUTTONS : NO_BUTTONS);
