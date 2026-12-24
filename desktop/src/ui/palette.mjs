/**
 * The colours of the app, by role. Plain values with no dependency, for every React Native platform.
 *
 * A screen asks for a role, `PALETTE[theme][role]`, and never for a scale. The names say what a
 * colour is for, so a theme can change the colour and the name stays true.
 * Why each value is what it is, and how to use the roles: docs/design/desktop-palette.md.
 * After any change: `node desktop/scripts/check-palette.mjs` and test/unit/palette.test.mjs.
 */

/** Copper. 50 to 950, light to dark. 100, 300, 500, 600, 900 and 950 are the site's own values. */
export const BRAND = Object.freeze({
  50: '#fdf3ec', 100: '#fbe6d8', 200: '#f7d0b5', 300: '#f0b48a', 400: '#dd8a59', 500: '#c2622f',
  600: '#a8481c', 700: '#8a3a12', 800: '#6e2e10', 900: '#52240e', 950: '#2b1a12',
});

/** Slate. 50, 100, 300, 500, 700, 800, 850 and 900 are the greys the site shows. */
export const NEUTRAL = Object.freeze({
  0: '#ffffff', 50: '#f6f7f9', 100: '#edeef3', 200: '#d9dbe1', 300: '#c1c3c8', 400: '#a4a7b0', 500: '#888c96',
  600: '#686c78', 700: '#555962', 750: '#464a54', 800: '#353841', 850: '#23262f', 900: '#17181c', 950: '#0b0c0f', 1000: '#000000',
});

const B = BRAND;
const N = NEUTRAL;

const ROLES = {
  light: {
    'surface-default': N[50], 'surface-sunken': N[100], 'surface-raised': N[0], 'surface-overlay': N[0],
    'text-default': N[900], 'text-muted': '#494d58', 'text-subtle': '#5f6370', 'text-disabled': N[400],
    'border-subtle': N[200], 'border-default': N[300], 'border-strong': '#7b7f8a',
    'action-primary': B[600], 'action-primary-hover': B[700], 'action-primary-active': B[800], 'text-on-accent': N[0],
    'action-disabled': '#e4e6eb', 'surface-accent': B[600], 'text-link': B[600], 'focus-ring': B[600],
    'surface-selected': B[100], 'border-selected': B[500], 'surface-text-selection': B[200], 'text-on-text-selection': N[900],
  },
  dark: {
    'surface-default': N[900], 'surface-sunken': '#101114', 'surface-raised': '#1f2127', 'surface-overlay': '#272a31',
    'text-default': '#e6e8ed', 'text-muted': N[300], 'text-subtle': '#9a9eaa', 'text-disabled': N[600],
    'border-subtle': '#2d3038', 'border-default': N[750], 'border-strong': '#7f838e',
    'action-primary': B[300], 'action-primary-hover': B[200], 'action-primary-active': B[400], 'text-on-accent': N[950],
    'action-disabled': '#2d3038', 'surface-accent': B[300], 'text-link': B[300], 'focus-ring': B[300],
    'surface-selected': '#3a2318', 'border-selected': B[500], 'surface-text-selection': B[800], 'text-on-text-selection': N[0],
  },
  hc: {
    'surface-default': N[0], 'surface-sunken': N[0], 'surface-raised': N[0], 'surface-overlay': N[0],
    'text-default': N[1000], 'text-muted': N[800], 'text-subtle': N[750], 'text-disabled': N[600],
    'border-subtle': N[600], 'border-default': N[700], 'border-strong': N[1000],
    'action-primary': B[700], 'action-primary-hover': B[800], 'action-primary-active': B[900], 'text-on-accent': N[0],
    'action-disabled': N[0], 'surface-accent': B[700], 'text-link': B[700], 'focus-ring': N[1000],
    'surface-selected': N[0], 'border-selected': B[700], 'surface-text-selection': N[1000], 'text-on-text-selection': N[0],
  },
  'hc-dark': {
    'surface-default': N[1000], 'surface-sunken': N[1000], 'surface-raised': N[1000], 'surface-overlay': N[1000],
    'text-default': N[0], 'text-muted': N[200], 'text-subtle': N[300], 'text-disabled': N[500],
    'border-subtle': N[500], 'border-default': N[400], 'border-strong': N[0],
    'action-primary': B[300], 'action-primary-hover': B[200], 'action-primary-active': B[100], 'text-on-accent': N[1000],
    'action-disabled': N[1000], 'surface-accent': B[300], 'text-link': B[300], 'focus-ring': N[0],
    'surface-selected': N[1000], 'border-selected': B[300], 'surface-text-selection': N[0], 'text-on-text-selection': N[1000],
  },
};

/**
 * A tone is a state. Each row is [fill, text on the fill, tint, text on the tint].
 * The fill is also the border: it is the colour a person tells tones apart by, so it is the one measured.
 */
const TONES = {
  light: {
    success: ['#3f9963', '#0b0c0f', '#e1f4e6', '#005b30'],
    danger: ['#8d1b14', '#ffffff', '#ffe9e5', '#8d1b14'],
    warning: ['#b07800', '#0b0c0f', '#faecda', '#6a4700'],
    info: ['#4670a8', '#ffffff', '#e4f0ff', '#264f84'],
    neutral: ['#6d6f72', '#ffffff', '#e6eaef', '#4a4c4e'],
    unmeasured: ['#333948', '#ffffff', '#e7e9ef', '#333948'],
    demo: ['#005c68', '#ffffff', '#daf4f9', '#005762'],
  },
  dark: {
    success: ['#3ea576', '#0b0c0f', '#153224', '#7dc9a2'],
    danger: ['#e03f32', '#0b0c0f', '#3f221e', '#ff9d8e'],
    warning: ['#d49b00', '#0b0c0f', '#36290f', '#dfb158'],
    info: ['#3d70d1', '#ffffff', '#1b2539', '#92b9ff'],
    neutral: ['#737478', '#ffffff', '#26282d', '#bebfc2'],
    unmeasured: ['#e7e9ee', '#0b0c0f', '#26282d', '#e7e9ee'],
    demo: ['#6ab9c7', '#0b0c0f', '#083138', '#86c3ce'],
  },
  hc: {
    success: ['#098356', '#ffffff', '#ffffff', '#000000'],
    danger: ['#70151d', '#ffffff', '#ffffff', '#000000'],
    warning: ['#946400', '#ffffff', '#ffffff', '#000000'],
    info: ['#2252b1', '#ffffff', '#ffffff', '#000000'],
    neutral: ['#58595d', '#ffffff', '#ffffff', '#000000'],
    unmeasured: ['#050607', '#ffffff', '#ffffff', '#000000'],
    demo: ['#00414a', '#ffffff', '#ffffff', '#000000'],
  },
  'hc-dark': {
    success: ['#40a777', '#0b0c0f', '#000000', '#ffffff'],
    danger: ['#e24134', '#0b0c0f', '#000000', '#ffffff'],
    warning: ['#d69c00', '#0b0c0f', '#000000', '#ffffff'],
    info: ['#517cb5', '#0b0c0f', '#000000', '#ffffff'],
    neutral: ['#797a7e', '#0b0c0f', '#000000', '#ffffff'],
    unmeasured: ['#8895b5', '#0b0c0f', '#000000', '#ffffff'],
    demo: ['#73bfcc', '#0b0c0f', '#000000', '#ffffff'],
  },
};

/**
 * An environment has no hue: it is a place, not a verdict. The last one, where the customers are, is solid ink;
 * the others are outlined. Each row is [fill, name on the fill, edge].
 */
const PLACES = {
  light: { 'env-development': ['#ffffff', N[900], '#6d717c'], 'env-acceptance': ['#e3e6ec', N[900], '#555962'], 'env-production': [N[850], N[0], N[850]] },
  dark: { 'env-development': ['#17181c', '#e6e8ed', '#8c909b'], 'env-acceptance': ['#353841', '#f1f2f5', '#a4a7b0'], 'env-production': ['#e6e8ed', N[950], '#e6e8ed'] },
  hc: { 'env-development': [N[0], N[1000], N[1000]], 'env-acceptance': [N[0], N[1000], N[1000]], 'env-production': [N[1000], N[0], N[1000]] },
  'hc-dark': { 'env-development': [N[1000], N[0], N[0]], 'env-acceptance': [N[1000], N[0], N[0]], 'env-production': [N[0], N[1000], N[0]] },
};

/** What tells a tone apart when its colour is not seen. A mark is text; `steps` counts filled bars out of three. */
export const CUES = Object.freeze({
  success: { mark: '✓', shape: 'circle' },
  danger: { mark: '✕', shape: 'square' },
  warning: { mark: '!', shape: 'diamond' },
  info: { mark: 'i', shape: 'circle' },
  neutral: { mark: '–', shape: 'circle' },
  unmeasured: { mark: '?', shape: 'square' },
  demo: { mark: 'D', shape: 'dashed frame' },
  'env-development': { steps: 1, shape: 'outlined tag' },
  'env-acceptance': { steps: 2, shape: 'outlined tag' },
  'env-production': { steps: 3, shape: 'solid tag' },
});

const toneRoles = ([tone, [fill, onFill, tint, text]]) => [
  [`surface-${tone}`, fill], [`text-on-${tone}`, onFill], [`surface-${tone}-subtle`, tint], [`text-${tone}`, text], [`border-${tone}`, fill],
];
const placeRoles = ([place, [fill, name, edge]]) => [[`surface-${place}`, fill], [`text-on-${place}`, name], [`border-${place}`, edge]];
const themeOf = (name) => Object.freeze({ ...ROLES[name], ...Object.fromEntries([...Object.entries(TONES[name]).flatMap(toneRoles), ...Object.entries(PLACES[name]).flatMap(placeRoles)]) });

/** `light`, `dark`, and `hc`, `hc-dark` for a person who asked the system for more contrast. */
export const PALETTE = Object.freeze(Object.fromEntries(Object.keys(ROLES).map((name) => [name, themeOf(name)])));
