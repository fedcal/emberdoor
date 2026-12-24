// Foundry: judges the controls of one page. Apache-2.0. Pure functions over facts.mjs: no file, no browser.
//
// Each result is { level, kind, node, detail }. `finding` fails the run, `advice` does not, and `unchecked` is
// something this run should have measured and could not: the run is then not a pass.

import { attr, classesOf, closest } from './html.mjs';
import { compile, mentionsBusy, splitTop } from './css.mjs';
import { hidesOutline, showsFocus } from '../../audit-accessibility/scripts/focus-style.mjs';

export const MIN_TARGET = 24;
export const GOOD_TARGET = 44;
const finding = (kind, node, detail) => ({ level: 'finding', kind, node, detail });
const advice = (kind, node, detail) => ({ level: 'advice', kind, node, detail });
const unchecked = (kind, node, detail) => ({ level: 'unchecked', kind, node, detail });

/** Text from a page is data: one line, no control or direction characters, quoted and cut. */
export function clean(value, max = 60) {
  const flat = String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 3)}...` : flat;
}
export const quoted = (value, max) => JSON.stringify(clean(value, max));
const plain = (text) => text.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();

function labels(f) {
  return f.fields.flatMap((n) => {
    if (f.labelsOf(n).some((l) => f.visibleText(l, n))) return [];
    const placeholder = attr(n, 'placeholder')?.trim();
    const name = f.nameOf(n) && !(n.tag === 'select' && !attr(n, 'aria-label') && !attr(n, 'aria-labelledby'));
    // WCAG technique G167: one field labelled by the button beside it, such as a search field.
    const home = closest(n.parent, (x) => x.tag === 'form' || f.buttons.some((b) => f.holds(x, b)));
    const alone = home && f.fields.filter((o) => f.holds(home, o)).length === 1 && f.buttons.some((b) => f.holds(home, b) && f.nameOf(b));
    if (alone && (name || f.labelsOf(n).some((l) => f.spoken(l)))) return [];
    return [placeholder
      ? finding('placeholder-as-label', n, `the placeholder ${quoted(placeholder)} is the only visible label, and it goes when a person types`)
      : finding('no-visible-label', n, 'no label tied to it that can be seen')];
  });
}

const ERROR_CLASS = /^(?:[\w-]*[-_])?(?:error|invalid)(?:[-_]{1,2}(?:message|text|feedback|msg|hint))?$/i;
function errors(f) {
  const dangling = [...f.fields, ...f.buttons].flatMap((n) => ['aria-describedby', 'aria-errormessage', 'aria-labelledby']
    .flatMap((a) => f.referenced(n, a).filter((r) => !r.node).map((r) => finding('error-not-tied', n, `${a} names ${quoted(r.id)}, which is not on the page`))));
  const tied = (n) => [...f.referenced(n, 'aria-describedby'), ...f.referenced(n, 'aria-errormessage')].filter((r) => r.node);
  const silent = f.fields.filter((n) => attr(n, 'aria-invalid') === 'true' && !['aria-describedby', 'aria-errormessage'].some((a) => attr(n, a)));
  const known = new Set(silent);
  // A text styled as an error, beside one field that does not point to it.
  const loose = f.nodes.filter((n) => classesOf(n).some((c) => ERROR_CLASS.test(c)) && !f.isGone(n) && !['input', 'select', 'textarea', 'form', 'label', 'fieldset'].includes(n.tag) && f.spoken(n))
    .flatMap((n) => {
      if (f.fields.some((x) => f.holds(n, x))) return [];
      const home = closest(n.parent, (x) => f.fields.some((y) => f.holds(x, y)));
      const near = home ? f.fields.filter((y) => f.holds(home, y)) : [];
      if (near.length !== 1 || known.has(near[0]) || tied(near[0]).some((r) => f.holds(r.node, n) || f.holds(n, r.node))) return [];
      return [finding('error-not-tied', near[0], `the message ${quoted(f.spoken(n))} is beside the field and the field does not point to it (aria-describedby)`)];
    });
  return [...dangling, ...silent.map((n) => finding('error-not-tied', n, 'aria-invalid is set and nothing says what is wrong (aria-describedby)')), ...loose];
}

function texts(f, words) {
  const missing = new Map();
  const judged = [...f.buttons, ...f.links].flatMap((n) => {
    const text = f.visibleText(n) || (n.tag === 'input' ? f.nameOf(n) : '');
    if (!text) {
      if (!f.nameOf(n)) return attr(n, 'title')?.trim() ? [advice('title-only', n, 'its only name is a title attribute, which a touch screen never shows')] : [finding('no-name', n, 'no text, no aria-label and no picture with a text: nobody can say what it does')];
      return [];
    }
    const lang = f.langOf(n);
    const lists = lang ? [words.languages[lang]].filter(Boolean) : Object.values(words.languages);
    if (lists.length === 0) { missing.set(lang, (missing.get(lang) ?? 0) + 1); return []; }
    const asButton = f.buttonLike.includes(n);
    if (!lists.some((l) => l[asButton ? 'button' : 'link'].includes(plain(text)))) return [];
    const longer = plain(f.nameOf(n)).length > plain(text).length;
    if (!asButton || longer) return [advice('vague-link', n, `${quoted(text)} does not say where it leads or what it does by itself`)];
    return [finding('vague-text', n, `${quoted(text)} does not say what happens: a verb and its object do`)];
  });
  return [...judged, ...[...missing].map(([lang, count]) => unchecked('vague-text', null, `${count} text(s) in the language ${quoted(lang)}, for which there is no word list (--words)`))];
}

function mainActions(f, { main }) {
  if (main === 'none') return [];
  return [...Map.groupBy(f.buttonLike.filter((n) => f.roleOf(n) !== 'menuitem' && f.roleOf(n) !== 'tab'), f.viewOf).entries()].flatMap(([view, list]) => {
    const where = view ? `in ${view.tag}${attr(view, 'id') ? `#${attr(view, 'id')}` : ''}` : 'on the page';
    const mains = [...new Map(list.filter(f.isMain).map((n) => [plain(f.nameOf(n)), n])).values()];
    if (mains.length > 1) return [finding('main-actions', mains[1], `${mains.length} different main actions ${where}: ${mains.slice(0, 4).map((n) => quoted(f.nameOf(n), 40)).join(', ')}`)];
    const seen = list.filter((n) => f.visibleText(n));
    if (mains.length === 0 && seen.length > 1 && !seen.some(f.isDanger)) return [unchecked('main-actions', seen[0], `${seen.length} buttons ${where} and none recognised as the main one: name it with --main '<selector>', or --main none`)];
    return [];
  });
}

const PAINT = /^(color|background(-color|-image)?|border(-.*)?|opacity|box-shadow|outline.*|filter|text-decoration.*|cursor)$/;
function states(f) {
  const { style } = f;
  const drawn = (n) => style.reaching(n).some((r) => r.conditions.length === 0 && ['color', 'background', 'background-color'].includes(r.name) && !/^(inherit|initial|unset|revert)$/.test(r.value));
  const all = [...f.buttons, ...f.fields, ...f.links].filter((n) => !f.offScreen(n));
  const lost = all.filter((n) => {
    const now = style.reaching(n, 'focus');
    const outline = now.filter((r) => /^outline(-style|-width|-color)?$/.test(r.name) && !r.compiled.pseudoElement).at(-1);
    return outline && hidesOutline(outline.name, outline.value) && !style.added(n, 'focus').some((r) => showsFocus(r.name, r.value));
  });
  const buttons = f.buttons.filter(drawn);
  const plainFocus = buttons.filter((n) => !lost.includes(n) && !style.reaching(n, 'focus').some((r) => /:focus/.test(r.selector) && PAINT.test(r.name)));
  const noDisabled = buttons.filter((n) => !style.added(n, 'disabled').some((r) => PAINT.test(r.name)));
  const isOff = (n) => attr(n, 'aria-busy') !== 'true' && (n.attrs.has('disabled') || attr(n, 'aria-disabled') === 'true');
  // `[hidden]` is a weak rule of the browser: any display set by the page wins, and the hidden part is seen.
  const shown = f.nodes.filter((n) => n.attrs.has('hidden') && attr(n, 'hidden') !== 'until-found' && !f.isGone(n) && !['svg', 'template'].includes(n.tag))
    .filter((n) => style.isShown(n));
  const sends = f.nodes.filter((n) => n.tag === 'form' && !f.isGone(n) && (attr(n, 'method') ?? '').toLowerCase() === 'post');
  const busy = style.rules.some(mentionsBusy);
  const moves = style.declarations.some((r) => /^animation(-iteration-count)?$/.test(r.name) && /\binfinite\b/.test(r.value));
  const calm = style.declarations.some((r) => r.conditions.some((c) => c.includes('prefers-reduced-motion')));
  const one = (list, make) => (list.length ? [make(list[0], list.length > 1 ? ` (${list.length} controls)` : '')] : []);
  return [
    ...one(shown, (n, more) => finding('hidden-shown', n, `marked hidden, and a display rule of the page shows it all the same${more}`)),
    ...one(lost, (n, more) => finding('focus-removed', n, `the focus outline is taken away and nothing is shown in its place${more}`)),
    ...one(plainFocus, (n, more) => advice('no-focus-style', n, `drawn by you, and its focus ring is left to the browser${more}`)),
    ...(noDisabled.some(isOff)
      ? one(noDisabled.filter(isOff), (n, more) => finding('no-disabled-style', n, `disabled, and it looks like the ones that work${more}`))
      : one(noDisabled, (n, more) => advice('no-disabled-style', n, `no style for a disabled button of this kind${more}`))),
    ...(!busy && sends.length ? [finding('no-busy-style', sends[0], 'the form sends data and no rule shows that it is being sent (aria-busy)')] : []),
    ...(moves && !calm ? [advice('no-reduced-motion', null, 'something moves without end and no rule stops it for people who ask for less motion')] : []),
  ];
}

function targets(f, { size }) {
  if (size === false) return [];
  const all = [...f.buttons, ...f.fields, ...f.links].filter((n) => !f.offScreen(n) && !f.inSentence(n) && !f.leftToBrowser(n));
  const sizes = all.map((n) => {
    const own = f.sizeOf(n);
    if (own.rest) return null; // measured in a browser and not shown at rest
    const label = ['checkbox', 'radio'].includes(f.typeOf(n)) ? f.labelsOf(n).find((l) => l.tag === 'label') : null;
    const more = label ? f.sizeOf(label) : null;
    return { n, ...own, low: more ? own.low.map((v, i) => Math.max(v, more.low[i])) : own.low, high: more ? own.high.map((v, i) => Math.max(v, more.high[i])) : own.high };
  }).filter(Boolean);
  const small = sizes.filter((s) => Math.min(...s.high) < MIN_TARGET && !s.spaced);
  const open = sizes.filter((s) => !small.includes(s) && !s.spaced && Math.min(...s.low) < MIN_TARGET);
  const tight = sizes.filter((s) => !small.includes(s) && !open.includes(s) && s.low[1] < GOOD_TARGET);
  const show = (s) => s.high.map((v, i) => (v === Infinity ? s.low[i] : v)).map((v) => Math.round(v * 10) / 10).join(' x ');
  const count = (list) => `${list.length} control${list.length === 1 ? '' : 's'}`;
  const lowest = [...tight].sort((a, b) => a.low[1] - b.low[1])[0];
  return [
    ...small.map((s) => finding('target-size', s.n, `${show(s)} CSS px, under ${MIN_TARGET} x ${MIN_TARGET}${s.measured ? ', with another target too close' : '; the spacing exception of SC 2.5.8 needs a browser'}`)),
    ...(lowest ? [advice('target-44', lowest.n, `${count(tight)} under ${GOOD_TARGET} px high; the lowest is ${Math.round(lowest.low[1])} px`)] : []),
    ...(open.length ? [unchecked('target-size', open[0].n, `${count(open)} whose size the stylesheet does not settle: measure them in a browser`)] : []),
  ];
}

/** Everything judged on one page. `options`: `words`, `main`, `size` (false leaves target size out). */
export function judge(facts, options) {
  return [...labels(facts), ...errors(facts), ...texts(facts, options.words), ...mainActions(facts, options), ...states(facts), ...targets(facts, options)];
}
export const selectorList = (text) => splitTop(text).map((s) => { const c = compile(s); if (!c.compounds) throw new Error(`cannot read the selector ${quoted(s)}`); return c; });
