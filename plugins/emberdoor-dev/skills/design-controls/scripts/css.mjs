// Emberdoor: which rules of a stylesheet reach an element, and which value wins. Apache-2.0. Node >= 22, no install.
//
// It reads rules, not layout. What it cannot evaluate (a structural pseudo-class, a nested selector) counts as
// "does not reach", so that a size or a state is never taken from a guess.

import { extractDeclarations, buildThemes, resolve } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { attr, classesOf } from './html.mjs';

const DISABLED = /^(is-|btn-|button-{1,2})?disabled$/i;
const BUSY = /(^|[-_])(loading|busy|pending|spinner|in-progress)([-_]|$)/i;

export function splitTop(text, separator = ',') {
  const out = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth -= 1;
    else if (c === separator && depth === 0) { out.push(text.slice(from, i)); from = i + 1; }
  }
  return [...out, text.slice(from)].map((s) => s.trim()).filter(Boolean);
}

/** The opposite of a state, so that a rule for a disabled button is told apart on a button that is disabled now.
    A disabled button is not a busy one. */
const OPPOSITE = { disabled: 'enabled', busy: 'idle', focus: null };
const AWAY = { disabled: ['aria-busy'], enabled: ['disabled', 'aria-disabled', 'data-disabled'], idle: ['aria-busy'] };

const PART = /([a-zA-Z*][\w-]*|\*)|#((?:\\.|[\w-])+)|\.((?:\\.|[^\s.#:[\]>+~,()])+)|\[\s*([\w:-]+)\s*(?:([~|^$*]?=)\s*("[^"]*"|'[^']*'|[^\]\s]+)\s*[is]?\s*)?\]|(::?)([\w-]+)(\()?|(&)/y;
const NOTHING = { compounds: null, specificity: [0, 0, 0] };
const cache = new Map();

/** One selector without commas, as compounds from right to left. */
export function compile(selector) {
  if (!cache.has(selector)) cache.set(selector, compileNew(selector));
  return cache.get(selector);
}
function compileNew(selector) {
  const compounds = [{ parts: [], combinator: null }];
  const specificity = [0, 0, 0];
  let nested = false;
  let pseudoElement = false;
  let i = 0;
  while (i < selector.length) {
    const gap = /\s*([>+~])\s*|\s+/y;
    gap.lastIndex = i;
    const g = gap.exec(selector);
    if (g) { if (compounds[0].parts.length) compounds.unshift({ parts: [], combinator: g[1] ?? ' ' }); i = gap.lastIndex; continue; }
    PART.lastIndex = i;
    const m = PART.exec(selector);
    if (!m) return NOTHING;
    i = PART.lastIndex;
    const add = (part, level) => { compounds[0].parts.push(part); if (level !== undefined) specificity[level] += 1; };
    if (m[1]) add({ tag: m[1].toLowerCase() }, m[1] === '*' ? undefined : 2);
    else if (m[2]) add({ id: m[2].replace(/\\/g, '') }, 0);
    else if (m[3]) add({ class: m[3].replace(/\\/g, '') }, 1);
    else if (m[4]) add({ attr: m[4].toLowerCase(), op: m[5], value: m[6]?.replace(/^["']|["']$/g, '') }, 1);
    else if (m[10]) { nested = true; add({ tag: '*' }); }
    else {
      let inner = '';
      if (m[9]) { const end = closing(selector, i); inner = selector.slice(i, end); i = end + 1; }
      if (m[7] === '::' || ['before', 'after', 'first-line', 'first-letter'].includes(m[8])) { pseudoElement = true; continue; }
      const list = ['not', 'is', 'where', 'has', 'any'].includes(m[8]) ? splitTop(inner).map(compile) : null;
      add({ pseudo: m[8], list });
      if (m[8] === 'where') continue;
      const inside = (list ?? [{ specificity: [0, 1, 0] }]).map((l) => l.specificity).sort(bySpecificity).at(-1) ?? [0, 0, 0];
      inside.forEach((v, k) => { specificity[k] += v; });
    }
  }
  return { compounds, specificity, nested, pseudoElement };
}
function closing(text, from) {
  let depth = 1;
  for (let i = from; i < text.length; i += 1) { if (text[i] === '(') depth += 1; if (text[i] === ')' && (depth -= 1) === 0) return i; }
  return text.length;
}
const bySpecificity = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

const all = (values) => (values.includes(false) ? false : values.includes(null) ? null : true);
const any = (values) => (values.includes(true) ? true : values.includes(null) ? null : false);

/** True, false, or null when it cannot be told. `state` is what the element is imagined to be in. */
function partMatches(node, p, state) {
  if (p.tag) return p.tag === '*' || p.tag === node.tag;
  if (p.id !== undefined) return attr(node, 'id') === p.id;
  if (p.class) return classesOf(node).includes(p.class) || (state === 'disabled' && DISABLED.test(p.class)) || (state === 'busy' && BUSY.test(p.class));
  if (p.attr) {
    if (state === 'disabled' && ['disabled', 'aria-disabled', 'data-disabled'].includes(p.attr)) return p.value !== 'false';
    if (state === 'busy' && (p.attr === 'aria-busy' || BUSY.test(p.attr) || BUSY.test(p.value ?? ''))) return p.value !== 'false';
    if (AWAY[state]?.includes(p.attr)) return false;
    const v = attr(node, p.attr);
    if (v === undefined || !p.op) return v !== undefined;
    return { '=': v === p.value, '~=': v.split(/\s+/).includes(p.value), '|=': v === p.value || v.startsWith(`${p.value}-`), '^=': v.startsWith(p.value), '$=': v.endsWith(p.value), '*=': v.includes(p.value) }[p.op];
  }
  if (p.list) {
    if (p.pseudo === 'has') return null;
    const inner = any(p.list.map((s) => matches(node, s, state)));
    return p.pseudo === 'not' ? (inner === null ? null : !inner) : inner;
  }
  const disabled = state === 'disabled' || (state !== 'enabled' && node.attrs.has('disabled'));
  const known = {
    disabled, enabled: !disabled, root: node.tag === 'html', focus: state === 'focus', 'focus-visible': state === 'focus', 'focus-within': state === 'focus',
    hover: false, active: false, checked: node.attrs.has('checked'), link: node.tag === 'a', 'any-link': node.tag === 'a', visited: false, target: false,
  };
  return p.pseudo in known ? known[p.pseudo] : null;
}

const places = new WeakMap();
/** The elements of a parent, and where each one stands. */
function childrenOf(parent) {
  if (!places.has(parent)) { const list = parent.parts.filter((x) => typeof x !== 'string'); places.set(parent, { list, at: new Map(list.map((x, i) => [x, i])) }); }
  return places.get(parent);
}
/** Steps for one question. A chain such as `a ~ b ~ c` on a long list has more ways than can be tried: past this, it cannot be told. */
const MAX_STEPS = 2000;

export function matches(node, selector, state = null) {
  if (!selector.compounds) return null;
  let steps = 0;
  const from = (n, i) => {
    if ((steps += 1) > MAX_STEPS) return null;
    const { parts } = selector.compounds[i];
    // The state belongs to the element itself, or to what it stands in (a busy form).
    const here = all(parts.map((p) => partMatches(n, p, i === 0 || state === 'busy' || state === 'focus' ? state : null)));
    if (here !== true || i === selector.compounds.length - 1) return here;
    const { combinator } = selector.compounds[i];
    const parent = n.parent?.tag === '#root' ? null : n.parent;
    if (combinator === '>') return parent ? from(parent, i + 1) : false;
    const search = (next) => { let r = false; for (let a = next(n); a && steps <= MAX_STEPS; a = next(a)) { const h = from(a, i + 1); if (h === true) return true; if (h === null) r = null; } return steps > MAX_STEPS ? null : r; };
    if (combinator === ' ') return search((a) => (a.parent && a.parent.tag !== '#root' ? a.parent : null));
    if (!n.parent) return false;
    const { list, at } = childrenOf(n.parent);
    if (combinator === '+') { const b = list[at.get(n) - 1]; return b ? from(b, i + 1) : false; }
    return search((b) => list[at.get(b) - 1]);
  };
  return from(node, 0);
}

/** All the sheets of a page, ready to be asked. */
export function styleOf(sheets) {
  const declarations = sheets.flatMap((s) => (s.declarations ??= extractDeclarations(s.text)));
  const tokens = buildThemes(declarations.filter((d) => d.name.startsWith('--'))).themes.get('default');
  const rules = declarations.filter((d) => d.selector && !d.conditions.some((c) => /^@(-\w+-)?(keyframes|font-face|page|property)/.test(c)))
    .flatMap((d, order) => splitTop(d.selector).map((s) => ({ ...d, order, compiled: compile(s) })))
    .filter((d) => d.compiled.compounds);
  const memo = new WeakMap();
  // Rules are looked up by one class, id or tag of their last compound, so that a page is not every rule times every element.
  const index = new Map();
  for (const r of rules) {
    const parts = r.compiled.compounds[0].parts;
    const key = parts.find((p) => p.id) ?? parts.find((p) => p.class && !DISABLED.test(p.class) && !BUSY.test(p.class)) ?? parts.find((p) => p.tag && p.tag !== '*');
    const name = key ? (key.id ? `#${key.id}` : key.class ? `.${key.class}` : key.tag) : '*';
    if (!index.has(name)) index.set(name, []);
    index.get(name).push(r);
  }
  const near = (node) => ['*', node.tag, `#${attr(node, 'id')}`, ...new Set(classesOf(node).map((c) => `.${c}`))].flatMap((k) => index.get(k) ?? []);
  /** Declarations that reach the element, weakest first. */
  const reaching = (node, state = null) => {
    if (!memo.has(node)) memo.set(node, new Map());
    const known = memo.get(node);
    if (!known.has(state)) known.set(state, near(node).filter((r) => !r.name.startsWith('--') && matches(node, r.compiled, state) === true)
      .sort((a, b) => bySpecificity(a.compiled.specificity, b.compiled.specificity) || a.order - b.order));
    return known.get(state);
  };
  const inline = (node) => extractDeclarations(`x{${attr(node, 'style') ?? ''}}`);
  const value = (raw) => {
    let v = raw.trim();
    for (let k = 0; k < 10 && v.includes('var('); k += 1) {
      const next = v.replace(/var\((--[\w-]+)(?:\s*,\s*([^()]*))?\)/g, (whole, name, fallback) => { const r = resolve(tokens, name); return r.error ? fallback ?? whole : r.value; });
      if (next === v) break;
      v = next;
    }
    return v;
  };
  const winner = (node, names) => {
    const all = [...reaching(node).filter((r) => names.includes(r.name) && r.conditions.length === 0 && !r.compiled.nested && !r.compiled.pseudoElement), ...inline(node).filter((d) => names.includes(d.name))];
    return all.filter((r) => r.important).at(-1) ?? all.at(-1);
  };
  return {
    rules, declarations, tokens, reaching,
    /** What only the state adds: declarations that do not reach the element without it. */
    added: (node, state) => { const rest = new Set(reaching(node, OPPOSITE[state])); return reaching(node, state).filter((r) => !rest.has(r)); },
    /** The value that wins outside media queries, or undefined. */
    declared: (node, ...names) => {
      const win = winner(node, names);
      return win && value(win.value).toLowerCase();
    },
    /**
     * The values that hold only at times: at some widths, while a field near it is in use, or by a rule that cannot be
     * told from the source (`:has`, `:nth-child`). Print and the preferences of a person are left out.
     */
    sometimes: (node, names) => near(node).filter((r) => names.includes(r.name) && !r.compiled.pseudoElement && !r.conditions.some((c) => /\bprint\b|prefers-|forced-colors/.test(c))).filter((r) => {
      const now = matches(node, r.compiled);
      if (r.conditions.length) return now !== false;
      return now === null || (now === false && !r.compiled.compounds[0].parts.some((p) => /^focus(-visible)?$/.test(p.pseudo ?? '')) && matches(node, r.compiled, 'focus') === true);
    }).map((r) => value(r.value).toLowerCase()),
    /** True when a rule gives a display to an element that carries `hidden`. */
    isShown: (node) => { const win = winner(node, ['display']); return Boolean(win) && value(win.value).toLowerCase() !== 'none'; },
  };
}

/** A length in CSS pixels, or null. `rem` is read at 16 px, the usual default; `em` depends on the element. */
export function px(value) {
  const m = /^(\d*\.?\d+)(px|rem)?$/.exec(value ?? '');
  if (!m || (!m[2] && Number(m[1]) !== 0)) return null;
  return Number(m[1]) * (m[2] === 'rem' ? 16 : 1);
}
export const mentionsBusy = (rule) => /aria-busy|:indeterminate|\bprogress\b/i.test(rule.selector) || [...rule.selector.matchAll(/[.[]([\w-]+)/g)].some((m) => BUSY.test(m[1]));
