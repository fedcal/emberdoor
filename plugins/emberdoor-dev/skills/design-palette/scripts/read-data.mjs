// Emberdoor: the colours in a file that is only data: JSON, a token file, a script with nothing but literals.
// Apache-2.0. Node >= 22, standard library only. Each value is a colour, is not one, or is named as a doubt.

/** Names under which a value is a colour, and not a word or a number that looks like one. */
export const COLOUR_KEY = /colou?r|palette|theme|background|\bbg|fill|stroke|border|outline|shadow|surface|\bink\b|accent|brand|primary|secondary|gradient/i;
const TOKEN = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|0x[0-9a-f]+|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?|[\w$]+|[{}[\],:]/gi;
const decode = (s) => s.slice(1, -1).replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})|\\([\s\S])/gi, (_, a, b, c, d) => (d === undefined ? String.fromCodePoint(Math.min(parseInt(a ?? b ?? c, 16), 0x10ffff)) : d));
const TRIPLE = /^\d{1,3}(?:\.\d+)?(?:deg|%)?(?:\s*[\s,/]\s*\d{1,3}(?:\.\d+)?%?){2,3}$/;
const CHANNELS = [['r', 'g', 'b'], ['red', 'green', 'blue'], ['h', 's', 'l'], ['hue', 'saturation', 'lightness'], ['h', 's', 'v'], ['h', 's', 'b'], ['l', 'c', 'h'], ['l', 'a', 'b'], ['c', 'm', 'y']];

/** Each value as `{ path, key, value, string, at }`, and each list or object, when it closes, as `{ path, closed, parent, at }`. */
function* valuesIn(text) {
  const open = []; let key = null; let last = null;
  const names = () => [...open.map((o) => o.key), key].filter(Boolean).join('-');
  for (const m of text.matchAll(TOKEN)) {
    const t = m[0];
    const top = open.at(-1);
    if (t === '{' || t === '[') { open.push({ kind: t, key, at: m.index, numbers: [], count: 0, keys: [], hex: false }); key = null; last = null; }
    else if (t === '}' || t === ']') {
      const o = open.pop();
      key = null; last = null;
      if (o) yield { path: [...open.map((x) => x.key), o.key].filter(Boolean).join('-'), closed: o, parent: open.at(-1), at: o.at };
    } else if (t === ':') { if (last !== null) { key = last.name; last.used = true; top?.keys.push(key.toLowerCase()); } last = null; }
    else if (t === ',') { if (top?.kind === '{') key = null; last = null; }
    else {
      const string = /^["'`]/.test(t);
      const name = string ? decode(t) : t;
      const isKey = top?.kind === '{' && key === null && /^\s*:/.test(text.slice(m.index + t.length, m.index + t.length + 200));
      last = { name };
      if (isKey) { if (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(name)) yield { path: names(), key: null, value: name, string, isKey, at: m.index + 1 }; continue; }
      if (top) { top.count += 1; if (/^-?\d/.test(t) && !/^0x/i.test(t)) top.numbers.push(Number(t)); if (key === 'hex') top.hex = true; }
      yield { path: names(), key, value: name, string, at: m.index + (string ? 1 : 0) };
    }
  }
}

const MEASURE = /width|height|size|radius|opacity|weight|spacing|duration|delay|index|blur|spread|offset|level|count|length|scale|threshold|space|gap|padding|margin|font/i;
const MAY_BE_A_WIDTH = /border|outline|stroke|shadow/i;
/**
 * Whether a whole number may be a colour, such as 16711680 for red. Under a name that says colour, any may be; under one that may
 * also be a width, from 256. With no such name, those with three bytes, or with four and no transparency. A smaller one is a number.
 */
function mayBeColour({ path, key, value }) {
  const n = Number(value);
  if (!/^\d+$/.test(value) || n > 0xffffffff) return false;
  const own = key ?? path.split('-').at(-1);
  if (MEASURE.test(own)) return false;
  const names = path.replace(/\btheme\b/gi, '');
  if (COLOUR_KEY.test(own) && !/^theme$/i.test(own) && !MAY_BE_A_WIDTH.test(own) && key) return true;
  if (COLOUR_KEY.test(names) && !MEASURE.test(names) && n >= 256) return true;
  return (n >= 0x10000 && n <= 0xffffff) || n >= 0xff000000;
}

/**
 * `use` gives what the caller knows of colours: `readable`, `named`, `inside(value, at, name, says)` for a longer string, `colour(c, at, name)`
 * and `doubt(what, at, text)`.
 */
export function fromData(text, use) {
  const lists = [];
  for (const v of valuesIn(text)) {
    const name = v.path || 'value';
    const says = COLOUR_KEY.test(name);
    if (v.closed) { lists.push(v); continue; }
    if (!v.string) {
      if (/^0x[0-9a-f]{6,8}$/i.test(v.value) || mayBeColour(v)) use.doubt('colour written as a number', v.at, `${name}: ${v.value}`);
      continue;
    }
    const s = v.value.trim();
    const colour = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) ? use.readable(s) : use.named(s);
    if (/^#[0-9a-f]{3,4}$/i.test(s) && (!says || v.isKey)) use.doubt('code that may be a colour', v.at, `${name}: ${s}`);
    else if (/^#/.test(s) && colour) use.colour(colour, v.at, name);
    else if (colour) { if (says) use.colour(colour, v.at, name); else use.doubt('word that is also a colour name', v.at, `${name}: ${s}`); }
    else if (/^\d{5,10}$/.test(s) && says && mayBeColour({ ...v, value: s })) use.doubt('colour written as a number', v.at, `${name}: ${s}`);
    else if (/^(?:0x)?(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) && (says || (/\d/.test(s) && /[a-f]/i.test(s)) || /^(.)\1(.)\2(.)\3$/.test(s))) use.doubt('code that may be a colour', v.at, `${name}: ${s}`);
    else if (TRIPLE.test(s) && !/viewbox/i.test(name)) use.doubt('numbers that may be a colour', v.at, `${name}: ${s}`);
    else use.inside(v.value, v.at, name, says);
  }
  for (const { path: name, closed: o, parent, at } of lists) {
    if (o.hex || parent?.hex) continue; // the same colour stands beside it as a code
    const channels = o.kind === '[' ? o.count === o.numbers.length && [3, 4].includes(o.count) && o.numbers.every((n) => n >= 0 && n <= 255) : CHANNELS.some((c) => c.every((k) => o.keys.includes(k)));
    if (channels) use.doubt('numbers that may be a colour', at, `${name || 'value'}: ${o.kind === '[' ? `[${o.numbers.join(', ')}]` : `{${o.keys.join(', ')}}`}`);
  }
}
