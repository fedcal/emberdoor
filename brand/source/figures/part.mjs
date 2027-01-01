/** A named piece of a figure. It has no `style`, which the app's policy refuses: a movement is a class, a pivot an attribute. */
const pivot = (at) => (at ? ` transform-origin="${at.replaceAll('px', '')}"` : '');

export const part = (name, classes, inner, at = '') => `<g class="${classes}" data-part="${name}"${pivot(at)}>${inner}</g>`;

/** A piece that moves while its owner works: the keyframes, the seconds of one turn (5 or 6, which divide 60) and the pivot. */
export const busy = (name, keyframes, seconds, inner, at = '') => part(name, `f-w a-${keyframes} s${seconds}`, inner, at);
