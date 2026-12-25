// Emberdoor: can the text of a label be seen, as far as the stylesheet tells? Apache-2.0. Node >= 22, no install.
//
// Three answers, for each trick that hides: true (hidden), false (not hidden), null (it depends on the layout, on a
// width, or on a state). Only labels are asked: a button may be transparent until the pointer is near.

import { attr, classesOf, up } from './html.mjs';
import { px } from './css.mjs';

const HIDDEN_CLASS = /^(sr-only|visually-?hidden|vh|screen-?reader(-text|-only)?|govuk-visually-hidden|cdk-visually-hidden|a11y-hidden|show-for-sr)$/i;
export const hiddenByClass = (n) => classesOf(n).some((c) => HIDDEN_CLASS.test(c));
export const isClip = (v) => /inset\((50|100)%|rect\((0|1px)(px)?[, ]|(circle|ellipse)\(0/.test(v ?? '');
const NO_TEXT = ['select', 'svg', 'datalist', 'textarea', 'script', 'style', 'template', 'noscript'];
const BLOCKS = ['div', 'p', 'li', 'dt', 'dd', 'legend', 'fieldset', 'section', 'article', 'header', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'td', 'th', 'caption', 'figcaption'];

const worst = (answers) => (answers.includes(true) ? true : answers.includes(null) ? null : false);
const PX = { px: 1, rem: 16, em: 16, vw: 13, vh: 9 };
/** Is a shift out of every screen? A percentage in height is a small thing: that is how a floating label moves. */
function far(value, axis) {
  return worst([...(value ?? '').matchAll(/(-?\d*\.?\d+)(px|rem|em|vw|vh|%)/g)].map(([, number, unit]) => {
    const v = Number(number);
    if (unit === '%') return Math.abs(v) >= 1000 ? true : Math.abs(v) >= (axis === 'x' ? 100 : 300) ? null : false;
    const moved = v * PX[unit];
    return moved <= -900 || moved >= 5000 ? true : moved <= -300 ? null : false;
  }));
}
const isZero = (v) => /^-?0*\.?0+%?$/.test((v ?? '').trim());
function moved(transform) {
  return worst([...(transform ?? '').matchAll(/(translate|scale)(x|y|3d)?\(([^()]*)\)/g)].map(([, what, axis, inner]) => {
    const [a, b] = inner.split(',');
    if (what === 'scale') return isTiny(a) || (b !== undefined && isTiny(b));
    return axis === 'y' ? far(a, 'y') : worst([far(a, 'x'), far(axis === 'x' ? '' : b, 'y')]);
  }));
}
const shifted = (translate) => { const [a, b] = (translate ?? '').split(/\s+/); return worst([far(a, 'x'), far(b, 'y')]); };
const isTiny = (v) => Math.abs(Number.parseFloat(v)) / (v.trim().endsWith('%') ? 100 : 1) <= 0.05;
const shrunk = (scale) => (scale ?? '').split(/\s+/).slice(0, 2).some((v) => v && isTiny(v));
const faint = (opacity) => opacity !== undefined && Number.parseFloat(opacity) / (opacity.endsWith('%') ? 100 : 1) <= 0.05;
function clear(color) {
  if (color === 'transparent') return true;
  if (/^#([0-9a-f]{3}0|[0-9a-f]{6}00)$/.test(color)) return true;
  const inner = /^[a-z-]+\((.*)\)$/.exec(color)?.[1];
  if (inner === undefined) return false;
  const alpha = inner.includes('/') ? inner.split('/')[1] : inner.split(',')[3];
  return alpha !== undefined && isZero(alpha);
}
/** The size in a `font-size`, or in the shorthand `font: 700 16px/1.5 serif`. Relative sizes give undefined: ask the parent. */
function letters(value) {
  const size = /(?:^|\s)(0|\d*\.?\d+(?:px|rem|em|%|pt|vw))(?=\/|\s|$)/.exec((value ?? '').replace(/calc\(([^\s()]+)\)/g, '$1'))?.[1];
  return size && !/\d(em|%)$/.test(size) ? size : undefined;
}
const tiny = (value) => { const size = letters(value); return size === undefined ? undefined : (px(size) ?? 99) <= 2; };

export function sightOf(style, holds) {
  const d = (n, ...names) => style.declared(n, ...names);
  /** `test` on the value that wins; null when another width or state gives the other answer. */
  const turned = (n, names, test) => {
    const base = test(d(n, ...names));
    return style.sometimes(n, names).some((v) => test(v) !== base) ? null : base;
  };
  /** Some properties do nothing on an inline element, and a `label` is one unless the styles say otherwise. */
  const onlyOnBlocks = (n, answer) => {
    if (answer !== true) return answer;
    const display = d(n, 'display');
    const parent = n.parent ? d(n.parent, 'display') ?? '' : '';
    const block = display ? !/^(inline|contents)$/.test(display) : BLOCKS.includes(n.tag) || /flex|grid/.test(parent) || /^(absolute|fixed)$/.test(d(n, 'position')) || /^(left|right)$/.test(d(n, 'float'));
    return block ? true : null;
  };
  const fadesIn = (n) => {
    const said = `${d(n, 'animation') ?? ''} ${d(n, 'animation-name') ?? ''} ${d(n, 'animation-fill-mode') ?? ''}`.trim();
    if (!said || said === 'none') return true; // no animation: transparent it stays
    const ends = style.declarations.filter((r) => r.name === 'opacity' && /^(to|100%)$/.test(r.selector.trim())
      && r.conditions.some((c) => /^@(-\w+-)?keyframes /.test(c) && said.split(/[\s,]+/).includes(c.split(' ')[1].toLowerCase())));
    return ends.length > 0 && !ends.some((r) => faint(r.value)) && /\b(forwards|both)\b/.test(said) ? false : null;
  };
  const collapsed = (n) => {
    if (!/hidden|clip/.test(`${d(n, 'overflow', 'overflow-y') ?? ''} ${d(n, 'overflow', 'overflow-x') ?? ''}`)) return false;
    if (![['height', 'block-size'], ['max-height'], ['width', 'inline-size'], ['max-width']].some((names) => (px(d(n, ...names)) ?? 9) <= 1)) return false;
    // It may grow in a flex row or up to its least size, and the text may show in the padding.
    const grows = /[1-9]/.test(d(n, 'flex', 'flex-grow') ?? '') || ['min-height', 'min-width', 'padding', 'padding-top', 'padding-bottom'].some((p) => !/^(0[a-z%]*|auto)?$/.test(d(n, p) ?? ''));
    return grows ? null : true;
  };
  const isPlaced = (n) => /^(absolute|fixed|relative)$/.test(d(n, 'position'));
  const TRICKS = [
    ['display', (n) => turned(n, ['display'], (v) => v === 'none')],
    ['clip', (n) => worst([turned(n, ['clip-path'], isClip), turned(n, ['clip'], isClip)])],
    ['left', (n) => isPlaced(n) && worst([['left', 'inset'], ['right', 'inset'], ['inset-inline-start', 'inset-inline']].map((names) => turned(n, names, (v) => far(v, 'x'))))],
    ['top', (n) => isPlaced(n) && worst([['top', 'inset'], ['bottom', 'inset']].map((names) => turned(n, names, (v) => far(v, 'y'))))],
    ['margin', (n) => worst(['margin-left', 'margin-top', 'margin-right', 'margin-inline-start'].map((p) => turned(n, [p, p === 'margin-inline-start' ? 'margin-inline' : 'margin'], (v) => far(v, 'y'))))],
    ['opacity', (n) => { const faded = turned(n, ['opacity'], faint); return faded === true ? fadesIn(n) : faded; }],
    ['filter', (n) => turned(n, ['filter'], (v) => /opacity\(0*\.?0+%?\)/.test(v ?? ''))],
    ['transform', (n) => onlyOnBlocks(n, worst([turned(n, ['transform'], moved), turned(n, ['translate'], shifted), turned(n, ['scale'], shrunk)]))],
    ['text-indent', (n) => onlyOnBlocks(n, turned(n, ['text-indent'], (v) => far(v, 'x')))],
    ['height', (n) => onlyOnBlocks(n, collapsed(n))],
    ['content-visibility', (n) => onlyOnBlocks(n, turned(n, ['content-visibility'], (v) => v === 'hidden'))],
    ['z-index', (n) => (isPlaced(n) && /^-/.test(d(n, 'z-index') ?? '') ? null : false)], // behind something, or behind nothing
    ['size', (n) => d(n, 'position') === 'absolute' && (px(d(n, 'width', 'inline-size')) ?? 9) <= 1 && (px(d(n, 'height', 'block-size')) ?? 9) <= 1],
  ];
  const boxes = new Map();
  /** The first trick that hides the box, or that may. */
  const box = (n) => {
    if (!boxes.has(n)) {
      const known = n.attrs.has('hidden') || hiddenByClass(n) ? [['hidden', true]] : TRICKS.map(([name, ask]) => [name, ask(n)]);
      boxes.set(n, known.find(([, a]) => a === true) ?? known.find(([, a]) => a === null) ?? ['', false]);
    }
    return boxes.get(n);
  };

  const INHERITED = {
    'font-size': (n) => (tiny(d(n, 'font-size', 'font')) === undefined ? undefined : turned(n, ['font-size', 'font'], (v) => tiny(v ?? '') ?? false)),
    visibility: (n) => (d(n, 'visibility') ? turned(n, ['visibility'], (v) => /^(hidden|collapse)$/.test(v)) : undefined),
    color: (n) => {
      const names = d(n, '-webkit-text-fill-color') ? ['-webkit-text-fill-color'] : ['color'];
      const value = d(n, ...names);
      if (!value || /^(inherit|unset)$/.test(value)) return undefined;
      const answer = turned(n, names, (v) => clear(v ?? ''));
      if (answer === false) return false;
      if (/\btext\b/.test(`${d(n, 'background-clip') ?? ''} ${d(n, '-webkit-background-clip') ?? ''}`)) return false; // the background paints the letters
      return d(n, 'text-shadow') ? null : answer;
    },
  };
  const inherited = Object.fromEntries(Object.keys(INHERITED).map((p) => [p, new Map()]));
  /** What the nearest element that says something about the property says. */
  const asks = (n, property) => {
    const memo = inherited[property];
    const path = [];
    let answer = false;
    for (const a of up(n)) {
      if (memo.has(a)) { answer = memo.get(a); break; }
      path.push(a);
      const own = INHERITED[property](a);
      if (own !== undefined) { answer = own; break; }
    }
    path.forEach((a) => memo.set(a, answer));
    return answer;
  };
  const text = (n) => { const known = Object.keys(INHERITED).map((p) => [p, asks(n, p)]); return known.find(([, a]) => a === true) ?? known.find(([, a]) => a === null) ?? ['', false]; };

  /**
   * `{ seen: true | false | null, why }`: is there a text in `label` that a person sees when `field` is on the screen?
   * A part that holds both, such as a closed panel, hides nothing from the person who opened it.
   */
  return (label, field) => {
    let why = '';
    for (const a of up(label)) {
      if (holds(a, field)) break;
      const [name, hidden] = box(a);
      if (hidden) return { seen: false, why: name };
      if (hidden === null) why ||= name;
    }
    let perhaps = '';
    const work = [[label, why]];
    while (work.length) {
      const [n, doubt] = work.pop();
      for (const part of n.parts) {
        if (typeof part === 'string') {
          if (!part.trim()) continue;
          const [name, hidden] = text(n);
          if (hidden) continue;
          if (hidden === false && !doubt) return { seen: true, why: '' };
          perhaps ||= doubt || name;
        } else if (attr(part, 'aria-hidden') !== 'true' && !NO_TEXT.includes(part.tag)) {
          const [name, hidden] = box(part);
          if (hidden !== true) work.push([part, doubt || (hidden === null ? name : '')]);
        }
      }
    }
    return { seen: perhaps ? null : false, why: perhaps };
  };
}
