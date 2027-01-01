/**
 * Sizes of controls and text, corners, heights, times. The same for every theme and every width.
 * Plain values with no dependency, for every React Native platform. Lengths are in density-independent
 * units, times in milliseconds. Colours: palette.mjs. Surfaces and light: aspect.mjs. Spaces and titles by
 * width: layout.mjs. Why, and where each may be used: docs/design/desktop-app.md.
 */
import { PALETTE } from './palette.mjs';

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const withOpacity = (hex, opacity) => `rgba(${channels(hex).join(', ')}, ${opacity})`;
/** `hex` with a `share` of `other` in it, as a solid colour: its contrast can be measured whatever lies behind. */
const mixed = (hex, other, share) => `#${channels(hex).map((value, i) => Math.round(value + (channels(other)[i] - value) * share).toString(16).padStart(2, '0')).join('')}`;
const forThemes = (make) => Object.freeze(Object.fromEntries(Object.entries(PALETTE).map(([theme, roles]) => [theme, Object.freeze(make(roles))])));

/** Height above the page. In dark a higher surface is also lighter; the shadow is never the only edge. */
export const ELEVATION = Object.freeze({
  flat: { offset: 0, radius: 0, opacity: 0 }, pressable: { offset: 3, radius: 10, opacity: 0.3 }, raised: { offset: 2, radius: 12, opacity: 0.08 }, floating: { offset: 16, radius: 48, opacity: 0.28 },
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

/**
 * `pulse` runs `pulses` times when something starts, then stops: nothing moves on its own for more than five seconds
 * (SC 2.2.2). `sweep` is the exception, one crossing of the bar of a loading: it lasts as long as the work, because a
 * bar that stops looks like work that stopped. Movement in the settings turns it off.
 */
export const MOTION = Object.freeze({ quick: 120, normal: 200, enter: 260, pulse: 1500, pulses: 3, sweep: 1600, curve: [0.2, 0, 0, 1] });
export const NO_MOTION = Object.freeze({ quick: 0, normal: 0, enter: 0, pulse: 0, pulses: 0, sweep: 0, curve: [0, 0, 1, 1] });

/** Smallest sides of what is pressed: the main ones, and the least WCAG 2.2 SC 2.5.8 allows. */
export const TARGET = Object.freeze({ main: 44, least: 24 });
/** `control` is the height of a button or a field, `row` the space above and below a line of a list, `space` what SPACING is multiplied by. */
export const DENSITY = Object.freeze({
  comfortable: { control: TARGET.main, row: 12, space: 1 }, compact: { control: 32, row: 7, space: 0.7 },
});
/**
 * Buttons, fields and dropdown menus. `icon` stands beside the text of the navigation, `buttonIcon` beside that of a
 * button: about 1.2 times the letters in both. `iconSide` is the side of a button where its icon is: a drawing has air of
 * its own, so it is less than `side`. `busy` is the turning sign: it has the same gap from the words as an icon, and takes
 * its room from the two sides, or from the icon when there is one, so the width stays. `ring` is the mark of the keyboard
 * focus, `ringGap` the space between it and the control.
 */
export const CONTROL = Object.freeze({ side: 22, iconSide: 18, busy: 14, icon: 20, buttonIcon: 18, iconGap: 8, edge: 1, ring: 3, ringGap: 2, labelGap: 6, between: 12 });
/** `option` is the least height of a choice, `inset` the air around the list, `open` its duration, `inSight` how many short choices are shown without a list, `searchFrom` from how many a list becomes a field with suggestions. */
export const MENU = Object.freeze({ least: 260, most: 440, height: 360, gap: 6, margin: 8, inset: 6, option: 36, open: 140, inSight: 7, searchFrom: 15, typing: 700 });
/** Where the pointer or the arrows are in a list. It never replaces the mark of what is chosen, and always comes with a bar in `text-default`. */
export const TINT = Object.freeze(Object.fromEntries(Object.entries(PALETTE).map(([theme, roles]) => [theme, withOpacity(roles['text-default'], 0.07)])));
const OVER = 0.12;
const DOWN = 0.25;
const PLAIN_DOWN = 0.2;
const DANGER = Object.freeze({ over: 0.22, down: 0.5 });
/** The fill of a danger button goes away from the colour of its words, so they are read better, never worse. */
const away = (words) => (channels(words).reduce((sum, value) => sum + value, 0) > 3 * 127 ? '#000000' : '#ffffff');
/**
 * What is pressed, with the pointer on it and while it is held down. The main action has roles of its own in the palette.
 * `plain` is for what has no surface of its own: a link, an entry of the navigation, the foot. Each step is at least
 * 1.15:1 from the one before, and a thicker edge, a bar or a glow goes with it: controls.test.mjs measures them.
 */
export const PRESS = forThemes((roles) => ({
  secondary: Object.freeze({ over: mixed(roles['surface-raised'], roles['text-default'], OVER), down: mixed(roles['surface-raised'], roles['text-default'], DOWN) }),
  danger: Object.freeze({ over: mixed(roles['surface-danger'], away(roles['text-on-danger']), DANGER.over), down: mixed(roles['surface-danger'], away(roles['text-on-danger']), DANGER.down) }),
  plain: Object.freeze({ over: withOpacity(roles['text-default'], OVER), down: withOpacity(roles['text-default'], PLAIN_DOWN) }),
}));
/**
 * The bar of a loading. `part` is how much of it moves while nobody knows how long it takes; `still` is into how many equal
 * pieces it is cut for who wants no movement: they fill it evenly, so they never look like an amount.
 */
export const WAIT = Object.freeze({ height: 10, part: 0.35, still: 9, line: 14 });
/** The line at the bottom of the window. Nothing passes behind it, so it is solid. */
export const FOOTER = Object.freeze({ height: 34, icon: 16 });
/** Every press is answered within `answer`. A wait is named after `wait`, stays at least `hold` so it does not flash, and is explained after `explain`. */
export const FEEDBACK = Object.freeze({ answer: 100, wait: 300, hold: 400, explain: 10000 });
