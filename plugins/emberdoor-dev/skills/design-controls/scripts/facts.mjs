// Emberdoor: what the controls of a page are, how they are named and labelled, and how big they are set.
// Apache-2.0. Node >= 22, no install. Facts only: judge.mjs decides what they mean.

import { attr, classesOf, closest, textOf, up } from './html.mjs';
import { matches, px } from './css.mjs';
import { hiddenByClass, sightOf } from './sight.mjs';

const BUTTON_INPUTS = ['submit', 'button', 'reset', 'image'];
const FIELD_ROLES = ['combobox', 'textbox', 'searchbox', 'listbox', 'spinbutton', 'slider', 'checkbox', 'radio', 'switch'];
const BUTTON_ROLES = ['button', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab'];
const typeOf = (n) => (attr(n, 'type') ?? (n.tag === 'button' ? 'submit' : 'text')).toLowerCase();
const roleOf = (n) => (attr(n, 'role') ?? '').trim().split(/\s+/)[0].toLowerCase();

const isField = (n) => n.tag === 'select' || n.tag === 'textarea' || (n.tag === 'input' && ![...BUTTON_INPUTS, 'hidden'].includes(typeOf(n)))
  || (!['input', 'button', 'a'].includes(n.tag) && FIELD_ROLES.includes(roleOf(n)) && roleOf(n) !== 'listbox') || (n.tag === 'button' && roleOf(n) === 'combobox');
const isButton = (n) => !isField(n) && (n.tag === 'button' || (n.tag === 'input' && BUTTON_INPUTS.includes(typeOf(n))) || BUTTON_ROLES.includes(roleOf(n)));
const isLink = (n) => !isButton(n) && ((n.tag === 'a' && n.attrs.has('href')) || roleOf(n) === 'link');
const styledAsButton = (n) => classesOf(n).some((c) => /^(btn|button|cta)([-_]|$)/i.test(c));

const words = (token) => token.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[-_:\s]+/);
const NOT_A_FILL = ['text', 'border', 'ring', 'outline', 'hover', 'focus', 'active', 'dark', 'from', 'to', 'via', 'fill', 'stroke', 'link', 'non', 'not', 'light', 'subtle', 'soft', 'ghost',
  'nav', 'navigation', 'navbar', 'menu', 'sidebar', 'toggle', 'header', 'footer', 'content', 'area', 'column', 'title', 'logo'];
/** A control marked as the main action by the names in common use. */
const saysMain = (name) => { const w = words(name); return (w.includes('primary') || w.includes('cta')) && !w.some((x) => NOT_A_FILL.includes(x)); };
/** In `modal-footer__btn--primary` the part before `__` says where the button stands, not what it is. */
const markedMain = (n) => classesOf(n).some((c) => saysMain(c) || (c.includes('__') && saysMain(c.slice(c.lastIndexOf('__') + 2))))
  || ['data-variant', 'data-priority', 'variant', 'color'].some((a) => /^(primary|main)$/i.test(attr(n, a) ?? ''));

/** A control marked as one that destroys: where it is confirmed, no other button is the main one. */
const markedDanger = (n) => classesOf(n).some((c) => words(c).some((w) => ['danger', 'destructive'].includes(w)));

export function factsOf({ nodes }, style, { main, measured } = {}) {
  const ids = new Map();
  for (const n of nodes) if (attr(n, 'id') && !ids.has(attr(n, 'id'))) ids.set(attr(n, 'id'), n);
  const labels = nodes.filter((n) => n.tag === 'label');
  const labelsFor = Map.groupBy(labels.filter((l) => attr(l, 'for')), (l) => attr(l, 'for'));

  const gone = new WeakMap();
  /** Out of the page for everybody: a template, an inert or aria-hidden part. */
  const isGone = (n) => {
    const path = [];
    let result = false;
    for (const a of up(n)) {
      if (gone.has(a)) { result = gone.get(a); break; }
      path.push(a);
      if (attr(a, 'aria-hidden') === 'true' || a.attrs.has('inert') || a.tag === 'template' || a.tag === 'noscript') { result = true; break; }
    }
    path.forEach((p) => gone.set(p, result));
    return result;
  };

  const seen = new Map();
  /** An element that is there for screen readers only, or not at all. */
  const unseen = (n) => {
    if (seen.has(n)) return seen.get(n);
    const d = (...names) => style.declared(n, ...names);
    const clip = `${d('clip-path') ?? ''} ${d('clip') ?? ''}`;
    const result = n.attrs.has('hidden') || hiddenByClass(n) || d('display') === 'none' || d('visibility') === 'hidden'
      || /inset\((50|100)%|rect\((0|1px)(px)?[, ]/.test(clip) || (d('position') === 'absolute' && (px(d('width', 'inline-size')) ?? 9) <= 1 && (px(d('height', 'block-size')) ?? 9) <= 1);
    seen.set(n, result);
    return result;
  };
  const holds = (a, b) => a.index <= b.index && b.index < a.end;
  const labelSight = sightOf(style, holds);
  /** The text a person sees in `n` when `n` itself is on the screen, without the parts for which `except` is true. */
  const visibleText = (n, except = () => false) => textOf(n, (x) => unseen(x) || attr(x, 'aria-hidden') === 'true' || ['select', 'svg', 'datalist'].includes(x.tag) || except(x));
  /** Clipped away or not displayed, other than by `hidden`, which a script takes off. */
  const offScreen = (n) => closest(n, (a) => !a.attrs.has('hidden') && unseen(a)) !== null;
  const spoken = (n) => {
    const parts = [];
    const read = [n];
    while (read.length) {
      const x = read.pop();
      if (typeof x === 'string') { parts.push(x); continue; }
      if (x !== n && (attr(x, 'aria-hidden') === 'true' || ['script', 'style', 'template'].includes(x.tag))) continue;
      const given = x !== n ? attr(x, 'aria-label') ?? (['img', 'area'].includes(x.tag) ? attr(x, 'alt') : undefined) : undefined;
      if (given !== undefined) { parts.push(given); continue; }
      for (let i = x.parts.length - 1; i >= 0; i -= 1) read.push(x.parts[i]);
    }
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  };
  const referenced = (n, name) => (attr(n, name) ?? '').split(/\s+/).filter(Boolean).map((id) => ({ id, node: ids.get(id) }));
  const nameOf = (n) => referenced(n, 'aria-labelledby').map((r) => r.node && spoken(r.node)).filter(Boolean).join(' ') || (attr(n, 'aria-label') ?? '').trim()
    || (n.tag === 'input' ? (attr(n, typeOf(n) === 'image' ? 'alt' : 'value') ?? ({ submit: 'Submit', reset: 'Reset' }[typeOf(n)] ?? '')).trim() : spoken(n));

  /** The words on a button: its text, or the `value` of an input. A picture has none. */
  const faceOf = (n) => {
    if (n.tag !== 'input') return visibleText(n);
    if (!['submit', 'button', 'reset'].includes(typeOf(n))) return '';
    return (attr(n, 'value') ?? { submit: 'Submit', reset: 'Reset' }[typeOf(n)] ?? '').trim();
  };

  const labelsOf = (n) => [...(labelsFor.get(attr(n, 'id')) ?? []), ...[closest(n, (x) => x.tag === 'label')].filter(Boolean), ...referenced(n, 'aria-labelledby').map((r) => r.node).filter(Boolean)];

  /** The size set by the stylesheet: what is proven at least and at most. Null when it does not say. */
  const sizeOf = (n) => {
    if (measured) { // written by the collector of rendered.mjs, in a page opened by this run
      const [w, h, spaced] = (attr(n, measured) ?? '0 0').split(' ');
      const size = [Number(w), Number(h)];
      return { low: size, high: size, measured: true, spaced: spaced === 'spaced', rest: !(size[0] > 0 && size[1] > 0) };
    }
    const d = (...names) => style.declared(n, ...names);
    const inline = n.tag === 'a' && !/block|flex|grid/.test(d('display') ?? '');
    if (inline) return { low: [0, 0], high: [Infinity, Infinity] };
    const borderBox = ['button', 'select'].includes(n.tag) || (n.tag === 'input' && ['checkbox', 'radio', ...BUTTON_INPUTS].includes(typeOf(n))) ? d('box-sizing') !== 'content-box' : d('box-sizing') === 'border-box';
    const bare = borderBox || (px(d('padding')) === 0 && ['0', 'none', '0px'].includes(d('border') ?? ''));
    const side = (size, min) => {
      const [set, least] = [px(d(...size)), px(d(...min)) ?? 0];
      return { low: Math.max(set ?? 0, least), high: set !== null && bare ? Math.max(set, least) : Infinity };
    };
    const [w, h] = [side(['width', 'inline-size'], ['min-width', 'min-inline-size']), side(['height', 'block-size'], ['min-height', 'min-block-size'])];
    // A line of text is as wide as its letters (5 px each is less than any readable size), a text field about 20 letters.
    const content = isField(n) ? (['checkbox', 'radio'].includes(typeOf(n)) || roleOf(n) ? 0 : 100) : visibleText(n).length * 5;
    return { low: [w.high === Infinity ? Math.max(w.low, content) : w.low, h.low], high: [w.high, h.high] };
  };
  const inSentence = (n) => isLink(n) && Boolean(n.parent) && ['p', 'li', 'td', 'dd', 'span', 'em', 'strong', 'small', 'label', 'blockquote', 'figcaption', 'div'].includes(n.parent.tag)
    && n.parent.parts.some((x) => typeof x === 'string' && /[\p{L}\p{N}]/u.test(x));
  const leftToBrowser = (n) => n.tag === 'input' && ['checkbox', 'radio', 'range', 'color', 'file'].includes(typeOf(n))
    && !['width', 'inline-size', 'height', 'block-size', 'appearance', '-webkit-appearance'].some((p) => style.declared(n, p) !== undefined);

  const hasMain = nodes.some((n) => n.tag === 'main' || roleOf(n) === 'main');
  const isOuter = (x) => ['header', 'footer'].includes(x.tag) && !closest(x.parent, (a) => ['main', 'article', 'section', 'aside', 'form', 'dialog'].includes(a.tag) || roleOf(a) === 'main');
  const isTop = (x) => hasMain || ['body', 'html', '#root'].includes(x.parent.tag);
  /** The header, the footer and the navigation of the site: they come with every page and have their own actions. */
  const isFrame = (x) => x.tag === 'nav' || ['navigation', 'banner', 'contentinfo'].includes(roleOf(x)) || (isOuter(x) && isTop(x));
  /** A header or a footer inside a plain wrapper, on a page with no `main`: of the site, or of a card? */
  const maybeFrame = (n) => closest(n, (x) => isOuter(x) && !isTop(x));
  const viewOf = (n) => closest(n, (x) => isFrame(x) || x.tag === 'dialog' || ['dialog', 'alertdialog', 'menu'].includes(roleOf(x)) || x.attrs.has('popover') || x.attrs.has('hidden'));
  const isMain = main ? (n) => main.some((s) => matches(n, s) === true) : markedMain;
  const controls = nodes.filter((n) => (isField(n) || isButton(n) || isLink(n)) && !isGone(n));
  return {
    nodes, ids, style, offScreen, holds, visibleText, faceOf, labelSight, maybeFrame, nameOf, labelsOf, referenced, spoken, sizeOf, inSentence, leftToBrowser, viewOf, isFrame, isMain, isDanger: markedDanger, typeOf, roleOf, isGone,
    fields: controls.filter(isField), buttons: controls.filter(isButton), links: controls.filter(isLink),
    buttonLike: controls.filter((n) => isButton(n) || (isLink(n) && styledAsButton(n)) || (isLink(n) && isMain(n))),
    langOf: (n) => (attr(closest(n, (x) => x.attrs.has('lang')) ?? { attrs: new Map() }, 'lang') ?? '').toLowerCase().split('-')[0],
  };
}

/** A short way to point at an element: tag, id or classes. */
export const pointTo = (n) => {
  const own = (x) => (attr(x, 'id') ? `${x.tag}#${attr(x, 'id')}` : `${x.tag}${classesOf(x).slice(0, 2).map((c) => `.${c}`).join('')}`);
  const home = attr(n, 'id') ? null : closest(n.parent, (x) => attr(x, 'id') || classesOf(x).length > 0);
  return home ? `${own(home)} ${own(n)}` : own(n);
};
