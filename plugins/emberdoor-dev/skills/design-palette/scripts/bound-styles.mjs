// Emberdoor: styles that a template or a component binds to an expression, read without running it.
// Apache-2.0. Node >= 22, standard library only.
//
// Angular `[style]`, `[ngStyle]`, `[style.x.unit]`, `host` and `@HostBinding`; Vue `:style`; Svelte `style:x`; Astro and
// JSX `style={{ ... }}`; the colour attributes of SVG bound the same way. Every branch of `a ? b : c`, `a || b` and
// `a ?? b` is a value. What only the running page knows (a variable, a call, `n + 'px'`) comes back as `computed`, so that
// a check can name it. HOLE stands in a text where such a part was.
export const HOLE = '\u0001';
const FAR = 20_000; // no style is longer: a bracket that is not closed by then is not followed
const PAIR = { '(': ')', '[': ']', '{': '}' };

/** The index after the string that starts at `i`. */
function afterString(t, i) {
  const q = t[i];
  for (let k = i + 1; k < t.length; k += 1) {
    if (t[k] === '\\') k += 1;
    else if (t[k] === q || (q !== '`' && t[k] === '\n')) return k + 1; // an apostrophe in a sentence ends with its line
    else if (q === '`' && t[k] === '$' && t[k + 1] === '{') k = closing(t, k + 1);
  }
  return t.length;
}
/** The index of the bracket that closes the one at `i`. */
export function closing(t, i) {
  const open = [];
  for (let k = i; k < Math.min(t.length, i + FAR); k += 1) {
    if (/["'`]/.test(t[k])) { k = afterString(t, k) - 1; continue; }
    if (PAIR[t[k]]) open.push(PAIR[t[k]]);
    else if (t[k] === open.at(-1)) { open.pop(); if (!open.length) return k; }
  }
  return t.length;
}
/** Every place between `s` and `e` that is in no string and no bracket. */
function* places(t, s, e) {
  for (let k = s; k < e; k += 1) {
    if (/["'`]/.test(t[k])) k = afterString(t, k) - 1;
    else if (PAIR[t[k]]) { yield k; k = closing(t, k); } else yield k;
  }
}
const find = (t, s, e, test) => { for (const k of places(t, s, e)) if (test(k)) return k; return -1; };
const trim = (t, s, e) => { while (s < e && /\s/.test(t[s])) s += 1; while (e > s && /\s/.test(t[e - 1])) e -= 1; return [s, e]; };
function split(t, s, e, mark) {
  const out = []; let from = s;
  for (const k of places(t, s, e)) if (t[k] === mark) { out.push([from, k]); from = k + 1; }
  return [...out, [from, e]].map(([a, b]) => trim(t, a, b)).filter(([a, b]) => b > a);
}

/** The places of the values an expression can have. */
function branches(t, s0, e0) {
  const [s, e] = trim(t, s0, e0);
  if (e <= s) return [];
  if (t[s] === '(' && closing(t, s) === e - 1) return branches(t, s + 1, e - 1);
  const ask = find(t, s, e, (k) => t[k] === '?' && !/[?.]/.test(t[k + 1]) && t[k - 1] !== '?');
  if (ask >= 0) {
    let depth = 0;
    const colon = find(t, ask + 1, e, (k) => { if (t[k] === '?' && !/[?.]/.test(t[k + 1]) && t[k - 1] !== '?') depth += 1; return t[k] === ':' && (depth -= 1) < 0; });
    if (colon >= 0) return [...branches(t, ask + 1, colon), ...branches(t, colon + 1, e)];
  }
  for (const sign of ['||', '??']) { const k = find(t, s, e, (i) => t.startsWith(sign, i)); if (k >= 0) return [...branches(t, s, k), ...branches(t, k + 2, e)]; }
  const and = find(t, s, e, (k) => t.startsWith('&&', k));
  return and >= 0 ? branches(t, and + 2, e) : [[s, e]];
}

export const FROM_THEME = /\b(theme|tokens?|vars)\b/i;
const NOTHING = /^(null|undefined|false|true|''|""|``)$/;
const themed = (code) => (FROM_THEME.test(code) ? 'var(--t)' : HOLE);
/** The text of a leaf: a string, a number, a template or a sum of them; null when it is a variable or a call. */
function textOf(t, s, e) {
  const parts = split(t, s, e, '+');
  const read = parts.map(([a, b]) => {
    const raw = t.slice(a, b);
    if (/^["']/.test(raw) && afterString(t, a) === b) return raw.slice(1, -1).replace(/\\(.)/g, '$1');
    if (raw[0] === '`' && afterString(t, a) === b) return raw.slice(1, -1).replace(/\$\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_, code) => themed(code));
    return /^-?[\d.]+$/.test(raw) ? raw : null;
  });
  return read.every((r) => r === null) ? null : read.map((r, i) => r ?? themed(t.slice(...parts[i]))).join('');
}

const withUnit = (value, unit) => (/^-?[\d.]+$/.test(value) ? (Number(value) ? `${value}${unit ?? 'px'}` : '0') : value);
/** `{ prop, value, at }` for one property bound to an expression. */
export function valuesOf(prop, t, s, e, unit) {
  return branches(t, s, e).flatMap(([a, b]) => {
    const raw = t.slice(a, b);
    if (NOTHING.test(raw)) return [];
    const value = textOf(t, a, b);
    return [{ prop, at: a + (/^["'`]/.test(raw) ? 1 : 0), value: value === null ? themed(raw) : withUnit(value, unit) }];
  });
}
/** Declarations of a text of CSS, with the parts that a template fills in as holes. */
export function declarationsIn(css, at) {
  const filled = css.replace(/\{\{[\s\S]*?\}\}|<%[\s\S]*?%>|<\?[\s\S]*?\?>|\$?\{[^{}]*\}/g, (m) => { const mark = themed(m); return mark.padEnd(m.length, ' '); });
  return [...filled.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)].map((m) => ({ prop: m[1], value: m[2].trim(), at: at + m.index + m[0].length - m[2].length }));
}

/** Declarations of an expression that gives a whole style: an object, a list of them, or a text. A variable comes back as `{ from: 'name' }`. */
export function styleOf(t, s, e) {
  return branches(t, s, e).flatMap(([a, b]) => {
    const raw = t.slice(a, b);
    if (NOTHING.test(raw)) return [];
    if (t[a] === '[' && closing(t, a) === b - 1) return split(t, a + 1, b - 1, ',').flatMap(([x, y]) => styleOf(t, x, y));
    if (t[a] === '{' && closing(t, a) === b - 1) return split(t, a + 1, b - 1, ',').flatMap(([x, y]) => {
      if (t.startsWith('...', x)) return styleOf(t, x + 3, y);
      const colon = find(t, x, y, (k) => t[k] === ':');
      const [name, unit] = t.slice(x, colon < 0 ? y : colon).trim().replace(/^["'`]|["'`]$/g, '').split('.');
      if (!/^-{0,2}[\w-]+$/.test(name)) return [{ from: name, at: x }];
      return colon < 0 ? [{ prop: name, value: HOLE, at: x }] : valuesOf(name, t, colon + 1, y, unit);
    });
    const text = textOf(t, a, b);
    return text === null ? [{ from: raw.replace(/\s+/g, ' ').slice(0, 60), at: a }] : declarationsIn(text, a + 1);
  });
}

const PAINT = 'fill|stroke|color|bgcolor|stop-color|flood-color';
const QUOTED = new RegExp(`(?<=[\\s"'\`])(?:\\[(?:(ngStyle|style|attr\\.style)|style\\.([\\w-]+)(?:\\.([\\w%]+))?|(?:attr\\.)?(${PAINT}))\\]|(?:v-bind|x-bind)?:(?:(style)|(${PAINT}))(?:\\.\\w+)*)\\s*=\\s*(["'])`, 'g');
const BRACED = new RegExp(`(?<=\\s)(?:(style)|(${PAINT}))=\\{`, 'g');
const DIRECTIVE = /(?<=\s)style:(-{0,2}[a-zA-Z][\w-]*)(?:\|important)?(?:\s*=\s*(?:(["'])([\s\S]*?)\2|(\{)|([^\s>"'{]+)))?/g;

/** Every style that a template binds: `{ found: [{ prop, value, at }], spans }`. `spans` are the places that were read. */
export function boundInMarkup(text) {
  const found = []; const spans = [];
  const add = (from, to, list) => { spans.push([from, to]); found.push(...list); };
  for (const m of text.matchAll(QUOTED)) {
    const [, whole, prop, unit, paint, vue, vuePaint, quote] = m;
    const s = m.index + m[0].length;
    const e = text.indexOf(quote, s);
    if (e >= 0 && e - s < FAR) add(m.index, e, whole || vue ? styleOf(text, s, e) : valuesOf(prop ?? paint ?? vuePaint, text, s, e, unit));
  }
  for (const m of text.matchAll(BRACED)) {
    const s = m.index + m[0].length;
    const e = closing(text, s - 1);
    add(m.index, e, m[1] ? styleOf(text, s, e) : valuesOf(m[2], text, s, e));
  }
  for (const m of text.matchAll(DIRECTIVE)) {
    const [all, prop, , quoted, brace, bare] = m;
    const end = m.index + all.length;
    if (brace) { const e = closing(text, end - 1); add(m.index, e, valuesOf(prop, text, end, e)); continue; }
    const value = quoted ?? bare;
    const from = value === undefined ? m.index : end - value.length - (quoted === undefined ? 0 : 1);
    if (/^\{[^{}]*\}$/.test(value ?? '')) add(m.index, end, valuesOf(prop, text, from + 1, from + value.length - 1));
    else add(m.index, end, [{ prop, at: from, value: value === undefined ? HOLE : value.replace(/\{[^{}]*\}/g, (c) => themed(c)) }]);
  }
  return { found, spans };
}

/** The same for a component: `host`, `@HostBinding` and what a statement sets on `el.style`, and the templates and stylesheets written inside it. */
export function boundInScript(whole) {
  const inner = [];
  for (const m of whole.matchAll(/(?:\b(template)\s*:\s*|\b(?:html|svg)(?=`)|\b(styles)\s*:\s*\[?\s*)(["'`])/g)) {
    let s = m.index + m[0].length;
    for (;;) {
      const e = afterString(whole, s - 1) - 1;
      inner.push({ kind: m[2] ? 'style' : 'markup', text: whole.slice(s, e), at: s });
      const next = m[2] && /^\s*,\s*["'`]/.exec(whole.slice(e + 1, e + 200));
      if (!next) break;
      s = e + 1 + next[0].length;
    }
  }
  const text = without(whole, inner.map((p) => [p.at, p.at + p.text.length]));
  const { found, spans } = boundInMarkup(text);
  const add = (from, to, list) => { spans.push([from, to]); found.push(...list); };
  for (const m of text.matchAll(/(?:["']\[style(?:\.([\w-]+)(?:\.([\w%]+))?)?\]["']|(?<=[{,]\s*)["']?(style)["']?)\s*:\s*(["'`])/g)) {
    const s = m.index + m[0].length; const e = afterString(text, s - 1) - 1;
    if (m[3] && !/\bhost\s*:\s*\{[^{}]*$/.test(text.slice(Math.max(0, m.index - 2000), m.index + 1))) continue;
    add(m.index, e, m[3] ? declarationsIn(text.slice(s, e), s) : m[1] ? valuesOf(m[1], text, s, e, m[2]) : styleOf(text, s, e));
  }
  for (const m of text.matchAll(/@HostBinding\(\s*["'](?:attr\.)?style(?:\.([\w-]+)(?:\.([\w%]+))?)?["']\s*\)\s*(?:(?:public|private|protected|readonly|get)\s+)*\w+(?:\(\))?(?:\s*:\s*[^={;\n]+)?\s*(=|\{\s*return\b)\s*/g)) {
    const s = m.index + m[0].length;
    const stop = find(text, s, Math.min(text.length, s + FAR), (k) => /[;\n}]/.test(text[k]));
    const e = stop < 0 ? Math.min(text.length, s + FAR) : stop;
    add(m.index, e, m[1] ? valuesOf(m[1], text, s, e, m[2]) : styleOf(text, s, e));
  }
  // Styles that a statement sets: `el.style.color = x`, `setProperty('color', x)`, `setStyle(el, 'color', x)`, `setAttribute('style', x)`.
  for (const m of text.matchAll(/\.style\.(cssText|[a-zA-Z]+)\s*=(?![=>])\s*|\.style\.setProperty\(\s*["'](-{0,2}[\w-]+)["']\s*,\s*|\bsetStyle\(\s*[^,()]+,\s*["']([\w-]+)["']\s*,\s*|\bsetAttribute\(\s*["']style["']\s*,\s*/g)) {
    const s = m.index + m[0].length;
    const stop = find(text, s, Math.min(text.length, s + FAR), (k) => /[;,)\n}]/.test(text[k]));
    const e = stop < 0 ? Math.min(text.length, s + FAR) : stop;
    const prop = m[1] ?? m[2] ?? m[3];
    add(m.index, e, prop && prop !== 'cssText' ? valuesOf(prop, text, s, e) : styleOf(text, s, e));
  }
  return { found, spans, inner };
}

/** The text with the places that were read already as blanks, every line kept. */
export function without(text, spans) {
  let out = ''; let at = 0;
  for (const [s, e] of spans.toSorted((a, b) => a[0] - b[0])) { if (s < at) continue; out += text.slice(at, s) + text.slice(s, e).replace(/[^\n]/g, ' '); at = e; }
  return out + text.slice(at);
}
