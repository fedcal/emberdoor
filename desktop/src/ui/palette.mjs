/**
 * The colours of the app, by role. Plain values with no dependency, for every React Native platform.
 *
 * They are the product's own, from brand/source/palette.mjs: change them there. Only the environments are
 * decided here. The build puts the values into the window, so nothing of brand/ is in the installed app.
 * A screen asks for a role, `PALETTE[theme][role]`, and never for a scale.
 * Why each value is what it is, and how to use the roles: docs/design/desktop-palette.md.
 * After any change: `node desktop/scripts/check-palette.mjs` and test/unit/palette.test.mjs.
 */
import { CUES as KIT_CUES, PALETTE as KIT, BRAND, NEUTRAL } from '../../../brand/source/palette.mjs';

export { BRAND, NEUTRAL };
const N = NEUTRAL;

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
  ...KIT_CUES,
  'env-development': { steps: 1, shape: 'outlined tag' },
  'env-acceptance': { steps: 2, shape: 'outlined tag' },
  'env-production': { steps: 3, shape: 'solid tag' },
});

const placeRoles = ([place, [fill, name, edge]]) => [[`surface-${place}`, fill], [`text-on-${place}`, name], [`border-${place}`, edge]];
const fromKit = (theme) => Object.entries(KIT[theme]).filter(([role]) => !role.includes('-env-'));
const themeOf = (theme) => Object.freeze(Object.fromEntries([...fromKit(theme), ...Object.entries(PLACES[theme]).flatMap(placeRoles)]));

/** `light`, `dark`, and `hc`, `hc-dark` for a person who asked the system for more contrast. */
export const PALETTE = Object.freeze(Object.fromEntries(Object.keys(KIT).map((theme) => [theme, themeOf(theme)])));
