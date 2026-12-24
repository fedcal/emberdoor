/**
 * Sizes of controls and text, corners, heights, times. The same for every theme and every width.
 * Plain values with no dependency, for every React Native platform. Lengths are in density-independent
 * units, times in milliseconds. Colours: palette.mjs. Surfaces and light: aspect.mjs. Spaces and titles by
 * width: layout.mjs. Why, and where each may be used: docs/design/desktop-app.md.
 */
import { PALETTE } from './palette.mjs';

const withOpacity = (hex, opacity) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${opacity})`;

/** Height above the page. In dark a higher surface is also lighter; the shadow is never the only edge. */
export const ELEVATION = Object.freeze({
  flat: { offset: 0, radius: 0, opacity: 0 }, raised: { offset: 2, radius: 12, opacity: 0.08 }, floating: { offset: 16, radius: 48, opacity: 0.28 },
});
/** `card` is also for what floats; `inner` for a sheet inside a panel, whose corner is closer to the edge. */
export const RADIUS = Object.freeze({ tag: 6, control: 10, inner: 16, card: 22, round: 999 });
/** Between things inside a card or a control. What changes with the width is SPACING in layout.mjs. */
export const SPACE = Object.freeze({ hair: 4, tight: 8, close: 12, normal: 16, wide: 24 });

/** The font of the system: nothing to download, and it follows the person's settings. Titles: TITLES in layout.mjs. */
export const TYPE = Object.freeze({
  heading: { size: 19, line: 26, weight: '600' },
  body: { size: 16, line: 24, weight: '400' }, label: { size: 15, line: 22, weight: '600' }, detail: { size: 14, line: 20, weight: '400' },
});

/** `pulse` runs `pulses` times when something starts, then stops: nothing moves on its own for more than five seconds (SC 2.2.2). */
export const MOTION = Object.freeze({ quick: 120, normal: 200, enter: 260, pulse: 1500, pulses: 3, curve: [0.2, 0, 0, 1] });
export const NO_MOTION = Object.freeze({ quick: 0, normal: 0, enter: 0, pulse: 0, pulses: 0, curve: [0, 0, 1, 1] });

/** Smallest sides of what is pressed: the main ones, and the least WCAG 2.2 SC 2.5.8 allows. */
export const TARGET = Object.freeze({ main: 44, least: 24 });
/** `control` is the height of a button or a field, `row` the space above and below a line of a list, `space` what SPACING is multiplied by. */
export const DENSITY = Object.freeze({
  comfortable: { control: TARGET.main, row: 12, space: 1 }, compact: { control: 32, row: 7, space: 0.7 },
});
/** Buttons, fields and dropdown menus. `busy` is the turning sign: it fits in `side`, so the words and the width stay. `ring` is the mark of the keyboard focus, `ringGap` the space between it and the control. */
export const CONTROL = Object.freeze({ side: 18, busy: 12, icon: 20, iconGap: 8, edge: 1, ring: 3, ringGap: 2, labelGap: 6, between: 12 });
/** `option` is the least height of a choice, `inset` the air around the list, `open` its duration, `inSight` how many short choices are shown without a list, `searchFrom` from how many a list becomes a field with suggestions. */
export const MENU = Object.freeze({ least: 260, most: 440, height: 360, gap: 6, margin: 8, inset: 6, option: 36, open: 140, inSight: 7, searchFrom: 15, typing: 700 });
/** Where the pointer or the arrows are in a list. It never replaces the mark of what is chosen, and always comes with a bar in `text-default`. */
export const TINT = Object.freeze(Object.fromEntries(Object.keys(PALETTE).map((theme) => [theme, withOpacity(PALETTE[theme]['text-default'], 0.07)])));
/** The line at the bottom of the window. Nothing passes behind it, so it is solid. */
export const FOOTER = Object.freeze({ height: 34, icon: 16 });
/** Every press is answered within `answer`. A wait is named after `wait`, stays at least `hold` so it does not flash, and is explained after `explain`. */
export const FEEDBACK = Object.freeze({ answer: 100, wait: 300, hold: 400, explain: 10000 });
