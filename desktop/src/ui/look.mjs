/**
 * Everything of the look that is not a colour role: glass, light, height, corners, spaces, type, motion.
 * Plain values with no dependency, for every React Native platform. Lengths are in density-independent
 * units, times in milliseconds. Why, and where each may be used: docs/design/desktop-app.md.
 */
import { PALETTE } from './palette.mjs';

const withOpacity = (hex, opacity) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${opacity})`;

/** 0.80 is the smallest opacity, rounded up, at which help text is readable over black and over white. */
const GLASS_OPACITY = 0.8;

/** Only for what floats over content that moves. `solid` is the same surface where there is no blur, or where a person asked for none. */
const glassOf = (theme) => (theme.startsWith('hc')
  ? { fill: PALETTE[theme]['surface-overlay'], solid: PALETTE[theme]['surface-overlay'], edge: PALETTE[theme]['border-strong'], blur: 0 }
  : { fill: withOpacity(PALETTE[theme]['surface-raised'], GLASS_OPACITY), solid: PALETTE[theme]['surface-overlay'], edge: PALETTE[theme]['border-default'], blur: 20 });
export const GLASS = Object.freeze(Object.fromEntries(Object.keys(PALETTE).map((theme) => [theme, Object.freeze(glassOf(theme))])));

/** What may be written or drawn straight on glass. Links, controls and states bring their own solid surface. */
export const ON_GLASS = Object.freeze({ text: ['text-default', 'text-muted'], edge: ['focus-ring'] });
/** Blurred layers on the screen at the same time: the top bar and one of panel, palette or dialog. */
export const MOST_BLURRED_LAYERS = 2;

/** The copper light. It stands only behind the thing that waits for the person; with nothing waiting it is off. */
export const LIGHT = Object.freeze({
  light: withOpacity(PALETTE.light['border-selected'], 0.16), dark: withOpacity(PALETTE.dark['border-selected'], 0.34),
  hc: 'transparent', 'hc-dark': 'transparent',
});

/** Height above the page. In dark a higher surface is also lighter; the shadow is never the only edge. */
export const ELEVATION = Object.freeze({
  flat: { offset: 0, radius: 0, opacity: 0 }, raised: { offset: 2, radius: 12, opacity: 0.08 }, floating: { offset: 16, radius: 48, opacity: 0.28 },
});
export const RADIUS = Object.freeze({ tag: 6, control: 10, card: 16, floating: 22, round: 999 });
export const SPACE = Object.freeze({ hair: 4, tight: 8, close: 12, normal: 16, wide: 24, section: 32, page: 48 });

/** The font of the system: nothing to download, and it follows the person's settings. */
export const TYPE = Object.freeze({
  figure: { size: 40, line: 44, weight: '300' }, title: { size: 28, line: 34, weight: '600' }, heading: { size: 19, line: 26, weight: '600' },
  body: { size: 16, line: 24, weight: '400' }, label: { size: 15, line: 22, weight: '600' }, detail: { size: 14, line: 20, weight: '400' },
});

/** `pulse` runs `pulses` times when something starts, then stops: nothing moves on its own for more than five seconds (SC 2.2.2). */
export const MOTION = Object.freeze({ quick: 120, normal: 200, enter: 260, pulse: 1500, pulses: 3, curve: [0.2, 0, 0, 1] });
export const NO_MOTION = Object.freeze({ quick: 0, normal: 0, enter: 0, pulse: 0, pulses: 0, curve: [0, 0, 1, 1] });

/** Smallest sides of what is pressed: the main ones, and the least WCAG 2.2 SC 2.5.8 allows. */
export const TARGET = Object.freeze({ main: 44, least: 24 });
/** `control` is the height of a button or a field, `row` the space above and below a line of a list, `card` inside a card. */
export const DENSITY = Object.freeze({
  comfortable: { control: TARGET.main, row: 12, card: 20, gap: 18 }, compact: { control: 32, row: 7, card: 14, gap: 12 },
});
/** Buttons, fields and dropdown menus. `ring` is the mark of the keyboard focus, `ringGap` the space between it and the control. */
export const CONTROL = Object.freeze({ side: 16, icon: 20, iconGap: 8, edge: 1, ring: 3, ringGap: 2, labelGap: 6, between: 12 });
/** `option` is the least height of a choice, `inset` the air around the list, `open` its duration, `searchFrom` the number of choices from which it can be searched. */
export const MENU = Object.freeze({ least: 260, most: 440, height: 360, gap: 6, margin: 8, inset: 6, option: 36, open: 140, searchFrom: 9, typing: 700 });
/** Where the pointer or the arrows are in a list. It never replaces the mark of what is chosen, and always comes with a bar in `text-default`. */
export const TINT = Object.freeze(Object.fromEntries(Object.keys(PALETTE).map((theme) => [theme, withOpacity(PALETTE[theme]['text-default'], 0.07)])));
/** The line at the bottom of the window. Nothing passes behind it, so it is solid. */
export const FOOTER = Object.freeze({ height: 34, icon: 16 });
/** Every press is answered within `answer`. A wait is named after `wait`, stays at least `hold` so it does not flash, and is explained after `explain`. */
export const FEEDBACK = Object.freeze({ answer: 100, wait: 300, hold: 400, explain: 10000 });
/** Widths of the window where the arrangement changes. */
export const BREAKPOINTS = Object.freeze({ menu: 760, compact: 1120 });
