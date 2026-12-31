/**
 * What a mockup may hold. A closed list: an element, an attribute or a style function that is not here is
 * refused, whether or not anybody thought of what it could do. The policy of the answer and the closed frame
 * stay as they are; this is for what they do not cover, such as a connection opened ahead of a request.
 *
 * It reads a stricter language than HTML, so that a browser cannot read the same text otherwise: every `<`
 * begins a tag of the list, a value is in quotes and holds no `<` or `>`, and there are no comments.
 */
const listed = (text) => new Set(text.trim().split(/\s+/));

export const ELEMENTS = listed(`
  html head title meta style body main header footer nav section article aside div span p h1 h2 h3 h4 h5 h6 ul ol li dl dt dd
  a strong em b i small mark code pre blockquote q cite abbr time hr br img figure figcaption
  table caption colgroup col thead tbody tfoot tr th td form fieldset legend label input button select optgroup option textarea progress meter details summary
  svg g defs symbol use path rect circle ellipse line polyline polygon text tspan desc lineargradient radialgradient stop clippath mask`);
const ATTRIBUTES = listed(`
  id class style title lang dir role hidden tabindex charset name content alt src href width height
  type value placeholder checked disabled readonly required selected multiple rows cols for min max step low high optimum open colspan rowspan scope span start datetime
  xmlns viewbox preserveaspectratio d x y x1 y1 x2 y2 cx cy r rx ry dx dy points transform offset gradientunits gradienttransform clippathunits maskunits
  fill fill-opacity fill-rule clip-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-opacity stop-color stop-opacity opacity color
  text-anchor dominant-baseline font-family font-size font-weight font-style letter-spacing clip-path mask`);
const NAMED = /^(?:aria|data)-[a-z0-9-]+$/;
const RULES = listed('media supports container keyframes layer');
const FUNCTIONS = listed(`
  var calc min max clamp rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix light-dark
  linear-gradient radial-gradient conic-gradient repeating-linear-gradient repeating-radial-gradient repeating-conic-gradient
  translate translatex translatey translate3d scale scalex scaley rotate skew skewx skewy matrix perspective
  blur brightness contrast drop-shadow grayscale hue-rotate invert opacity saturate sepia cubic-bezier steps
  minmax repeat fit-content circle ellipse inset polygon path counter counters and or not is where has nth-child nth-of-type nth-last-child`);

const TINY = String.raw`data:image/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}`;
const PICTURE = new RegExp(`^${TINY}$`);
const PLACE_HERE = /^#[A-Za-z0-9_-]*$/;
/** The only two things `url()` may hold: a part of this drawing, and a picture written in it. */
const HARMLESS_URL = new RegExp(`\\burl\\((["']?)(?:#[A-Za-z0-9_-]+|${TINY})\\1\\)`, 'gi');
/** The attributes that say what kind of thing they are, each with the values it may have. */
const VALUES = {
  src: (value, element) => element === 'img' && PICTURE.test(value),
  href: (value, element) => ['a', 'use'].includes(element) && PLACE_HERE.test(value),
  name: (value, element) => element !== 'meta' || ['viewport', 'description', 'color-scheme', 'theme-color'].includes(value.toLowerCase()),
  charset: (value) => /^utf-8$/i.test(value),
  xmlns: (value) => value === 'http://www.w3.org/2000/svg',
};
/** Words for the person: nothing in them is read as a style. */
const WORDS = listed('id class title lang dir role alt value placeholder content for datetime name src href xmlns charset');

const PLAIN = /^[A-Za-z@][A-Za-z0-9:-]{0,39}$/;
/** A reason repeats a plain name from the file, or none. */
const called = (name, otherwise) => (PLAIN.test(name) ? name : otherwise);

/** The name that stands before a "(". */
const BEFORE = /[^\s:;,(){}[\]*/+"'!=<>|~.#]*$/;
const LONGEST = 60;

/** Why a style is refused, or null. */
function faultInStyle(css) {
  if (/[\\<&]/.test(css)) return 'a style with "\\", "<" or "&" in it';
  const rest = css.replace(HARMLESS_URL, ' ');
  for (const [, name] of rest.matchAll(/@([^\s({;"']*)/g)) if (!RULES.has(name.toLowerCase())) return `the style rule ${called(`@${name}`, 'with an odd name')}`;
  for (const { index } of rest.matchAll(/\(/g)) {
    const [name] = BEFORE.exec(rest.slice(Math.max(0, index - LONGEST), index));
    if (name !== '' && !FUNCTIONS.has(name.toLowerCase())) return `the style function ${called(name, 'with an odd name')}()`;
  }
  return null;
}

function faultInAttribute(element, name, value) {
  const lower = name.toLowerCase();
  if (!ATTRIBUTES.has(lower) && !NAMED.test(lower)) return `the attribute ${called(name, 'with an odd name')}`;
  if (Object.hasOwn(VALUES, lower) && !VALUES[lower](value ?? '', element)) return `that value of the attribute ${lower}`;
  if (WORDS.has(lower) || NAMED.test(lower)) return null;
  const fault = faultInStyle(value ?? '');
  return fault && `${fault}, in the attribute ${lower}`;
}

const START = /<([A-Za-z][^\s/>]*)/y;
const END = /<\/([A-Za-z][^\s/>]*)\s*>/y;
const ATTRIBUTE = /\s+([^\s=<>"'/]+)(?:=(?:"([^"<>]*)"|'([^'<>]*)'))?/y;
const CLOSE = /\s*(\/?)>/y;
const TEXT = /[^<]+/y;
const DOCTYPE = /^\uFEFF?\s*<!doctype html>/i;

/** Why this text is not shown as a mockup, in words that follow "it holds", or null when all of it is on the list. */
export function faultOf(html) {
  let at = DOCTYPE.exec(html)?.[0].length ?? 0;
  const take = (pattern) => { pattern.lastIndex = at; const found = pattern.exec(html); if (found) at = pattern.lastIndex; return found; };
  while (at < html.length) {
    if (take(TEXT)) continue;
    const end = take(END);
    if (end) { if (!ELEMENTS.has(end[1].toLowerCase())) return `the element ${called(end[1], '') ? `<${end[1]}>` : 'with an odd name'}`; continue; }
    const start = take(START);
    if (!start) return 'a "<" that begins no element, such as a comment';
    const element = start[1].toLowerCase();
    if (!ELEMENTS.has(element)) return `the element ${called(element, '') ? `<${element}>` : 'with an odd name'}`;
    for (let found = take(ATTRIBUTE); found; found = take(ATTRIBUTE)) {
      const fault = faultInAttribute(element, found[1], found[2] ?? found[3]);
      if (fault) return `${fault}, on <${element}>`;
    }
    const close = take(CLOSE);
    if (!close) return `a tag <${element}> that is not written plainly: each value in quotes, without "<" and ">"`;
    if (element === 'style') {
      const until = html.indexOf('<', at);
      const fault = close[1] || until < 0 || !/^<\/style\s*>/i.test(html.slice(until, until + 40)) ? 'a <style> that is not closed plainly' : faultInStyle(html.slice(at, until));
      if (fault) return fault;
      at = until;
    }
  }
  return null;
}
