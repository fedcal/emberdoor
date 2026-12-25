/**
 * A named piece of a figure. It carries no `style`: the policy of the app refuses one written on an element,
 * so a movement is a class (style.mjs has the list) and a pivot is an attribute.
 */
const pivot = (at) => (at ? ` transform-origin="${at.replaceAll('px', '')}"` : '');

export const part = (name, classes, inner, at = '') => `<g class="${classes}" data-part="${name}"${pivot(at)}>${inner}</g>`;

/** A piece that moves while its owner works: the keyframes, the seconds of one turn (5 or 6, which divide 60) and the pivot. */
export const busy = (name, keyframes, seconds, inner, at = '') => part(name, `f-w a-${keyframes} s${seconds}`, inner, at);
