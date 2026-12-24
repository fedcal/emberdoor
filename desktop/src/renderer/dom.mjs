/** Builds elements. Text is always text: no function here, or anywhere in the window, parses HTML. */
export function h(tag, properties = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(properties)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (name === 'value') element.value = value;
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return element;
}

const MARKS = { success: '✓', danger: '✕', warning: '!', info: 'i', neutral: '–' };
export const mark = (tone) => h('span', { 'aria-hidden': 'true', class: 'mark' }, MARKS[tone]);

/** A state: a shape, a word and a colour, in that order of importance (WCAG 2.2 SC 1.4.1). */
export const badge = (tone, text) => h('span', { class: `badge ${tone}` }, mark(tone), text);

export const message = (tone, text) => h('p', { class: `message ${tone}` }, mark(tone), h('span', {}, text));

export const facts = (...pairs) => h('dl', {}, pairs.map(([term, ...values]) => h('div', {}, h('dt', {}, term), h('dd', {}, ...values))));
