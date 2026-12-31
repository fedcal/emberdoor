/**
 * A named piece of a figure. It carries no `style`: the policy of the app refuses one written on an element,
 * so a movement is a class (style.mjs has the list) and a pivot is an attribute.
 */
const pivot = (at) => (at ? ` transform-origin="${at.replaceAll('px', '')}"` : '');

export const part = (name, classes, inner, at = '') => `<g class="${classes}" data-part="${name}"${pivot(at)}>${inner}</g>`;

/** A piece on the desk that takes part in the work, by its name in plays.mjs. */
export const busy = (name, inner, at = '') => part(name, `w-${name}`, inner, at);
