#!/usr/bin/env node
// Emberdoor: lists every colour a repository already uses, with each place, before anybody makes a new palette.
// Apache-2.0. Node >= 22, standard library only. Reads files, changes none.
//
// Usage: node extract-colours.mjs [folder] [--exclude <path>]... [--json report.json]
//
// Read whole, a closed list: CSS, SCSS, Less, PostCSS; JSON and token files; a script that holds only literals (a theme, the
// settings of Tailwind); HTML and SVG with no program in them; Android and Apple colour files with nothing but colours.
// Read in part, and NOT READ all the same: every other script, Vue, Svelte, Astro, the templates of a server, Dart, indented
// Sass. The colours found there are listed, and the file is named, because a program can make a colour in ways that no reader
// covers. Any other file that may be the source of a program that draws is NOT READ, whatever is seen in it.
// So are a repository inside this one, a link to a place that is not read, a file with a NUL byte.
// Documents, pictures and fonts are counted, and so are files with secrets, which are not opened.
//
// Folders in which no interface is written: name them once in the settings of the project, .emberdoor/config.json,
// { "architecture": { "foldersWithoutInterface": ["backend"] } }. The output lists them. For one run: --exclude backend.
//
// Exit codes: 0 every file that can draw was read whole; 2 a part was not, or there was no colour at all.

import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { isMain, parseCssColor } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { leftOut, listFiles, parseOptions, pathMatcher, rootProblem, strangeEntry } from '../../find-existing-code/scripts/sources.mjs';
import { arbitraryClasses } from '../../design-tokens/scripts/tailwind-classes.mjs';
import { boundInMarkup, boundInScript, declarationsIn, HOLE, without } from './bound-styles.mjs';
import { countsOf, NUL, strangers, unnoticedLine } from './file-kinds.mjs';
import { separation, toHex } from './palette-color.mjs';
import { projectFolders } from './project-folders.mjs';
import { COLOUR_KEY, fromData } from './read-data.mjs';
import { readStylesheet } from './read-stylesheet.mjs';
import { hasProgram, holdsData, isColourList, isData, partName, tagsOf } from './whole-files.mjs';
import { flat } from '../../../lib/printable.mjs';

const NEAR = 0.02; // Emberdoor's judgement: two colours this close in OKLab were meant to be one
const MAX_BYTES = 2 * 1024 * 1024;
const SHOWN = 6;
const STYLE = new Set(['.css', '.scss', '.less', '.pcss', '.postcss']);
/** Pages that a server fills in: read like HTML, with the code between their marks read like a script. */
export const TEMPLATES = ['.php', '.phtml', '.erb', '.ejs', '.twig', '.jinja', '.jinja2', '.j2', '.njk', '.liquid', '.hbs', '.handlebars', '.mustache', '.cshtml', '.razor', '.jsp', '.ftl', '.tpl', '.heex', '.leex'];
const MARKUP = new Set(['.html', '.htm', '.xhtml', '.vue', '.svelte', '.astro', '.svg', ...TEMPLATES]);
const SCRIPTS = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx']);
export const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;
export const FUNCTION = /\b(?:rgba?|hsla?|oklch|oklab)\((?:[^()]|\((?:[^()])*\))*\)/gi;
/** Functions that make a colour, of CSS, Sass, Less and Tailwind. `rgb(` is here for one that was too deep to be read. */
const COMPUTED = /(?<![\w-])(?:rgba?|hsla?|oklch|oklab|color-mix|color|lab|lch|hwb|hsva?|argb|device-cmyk|contrast-color|darken|lighten|saturate|desaturate|gr[ae]yscale|invert|complement|opacify|transparentize|fade|fade-?in|fade-?out|spin|mix|tint|shade|contrast|multiply|screen|overlay|softlight|hardlight|difference|exclusion|average|negation|(?:scale|adjust|change)-color|adjust-hue|color\.(?:adjust|scale|change|mix|invert|complement|grayscale|hwb)|theme|--theme|--alpha)\(/i;
const SUM = /#[0-9a-f]{3,8}\s+[+*-]\s+[#$@\d]/i;
/** Properties that can show a colour besides those of COLOUR_PROPERTY, and properties whose words are names of something else. */
const MAY_PAINT = /^(?:filter|backdrop-filter|initial-value|list-style(?:-image)?|(?:-webkit-|-moz-|-ms-|-o-)[\w-]+|mask(?:-[\w-]+)?|border-image(?:-[\w-]+)?|content|cursor|shape-outside)$/i;
const NAMES_THINGS = /^(?:font|grid|animation|transition|view-transition|container|counter|will-change|anchor|position|page|scroll-timeline|view-timeline|timeline|syntax|src|quotes|override-colors)/i;
const SYSTEM = /(?<![\w$@.-])(?:canvas(?:text)?|linktext|visitedtext|activetext|button(?:face|text|border)|field(?:text)?|highlight(?:text)?|selecteditem(?:text)?|mark(?:text)?|graytext|accentcolor(?:text)?)(?![\w-])/gi;
const COLOUR_PROPERTY = /^(?:(?:background|border|outline|column-rule|text-decoration|text-emphasis|caret|accent|scrollbar|stop|flood|lighting)(?:-[a-z]+)*-?(?:color)?|color|fill|stroke|box-shadow|text-shadow|--[\w-]+|[$@][\w-]+)$/i;
const TAILWIND = /\b(?:bg|text|border|ring|fill|stroke|from|via|to|divide|outline|shadow|accent|caret|decoration|placeholder)-((?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|[1-9]00|950))\b/g;

const ROLE_BY_NAME = [
  ['state: error', /(^|[^a-z0-9])(error|danger|destructive|critical|invalid)/i], ['state: success', /(^|[^a-z0-9])(success|positive|valid(?!at))/i],
  ['state: warning', /(^|[^a-z0-9])(warn|caution|attention)/i], ['state: information', /(^|[^a-z0-9])(info|notice)/i],
  ['action', /(^|[^a-z0-9])(brand|primary|accent|action|link|cta)/i], ['text', /(^|[^a-z0-9])(text|fg|foreground|ink|on-)/i],
  ['surface', /(^|[^a-z0-9])(bg|background|surface|paper|canvas)/i], ['border', /(^|[^a-z0-9])(border|outline|divider|ring|stroke)/i],
];
const ROLE_BY_PROPERTY = [['surface', /^background/i], ['border', /^(border|outline|column-rule)/i], ['text', /^(color|text-decoration|caret|-webkit-text)/i], ['icon', /^(fill|stroke)$/i], ['shadow', /shadow$/i]];
const rolesOf = (name) => [ROLE_BY_PROPERTY.find(([, re]) => re.test(name)), ...(/^[a-z-]+$/i.test(name) && ROLE_BY_PROPERTY.some(([, re]) => re.test(name)) ? [] : [ROLE_BY_NAME.find(([, re]) => re.test(name))])].filter(Boolean).map(([role]) => role);

/** Comments become spaces, so that every line keeps its number. Quotes and `//` inside an address are respected. */
export function blank(text, { line, block = true }) {
  const re = new RegExp([`"(?:\\\\.|[^"\\\\\\n])*"`, `'(?:\\\\.|[^'\\\\\\n])*'`, `url\\([^)]*\\)`, ...(block ? ['\\/\\*[\\s\\S]*?\\*\\/'] : []), ...(line ? ['(?<![:\\w])\\/\\/[^\\n]*'] : [])].join('|'), 'g');
  return text.replace(re, (m) => (/^\/[/*]/.test(m) ? m.replace(/[^\n]/g, ' ') : m));
}
export const lineCounter = (text) => { const starts = [0]; for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1); return (at) => { let [lo, hi] = [0, starts.length - 1]; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= at) lo = mid; else hi = mid - 1; } return lo + 1; }; };

const readable = (literal) => { const c = parseCssColor(literal); return c && !c.outOfGamut ? { hex: toHex(c.rgb), alpha: c.alpha } : null; };

/** Colours, uses of variables and computed values in a stylesheet. `offset` is where the text starts in the file. */
function fromStyle(text, at, note, offset = 0, strict = false) {
  const { parts, whole } = readStylesheet(text);
  if (strict && !whole) note.unread('stylesheet with a bracket that is not closed', at(offset + text.length - 1), 'read to the end as it stands');
  for (const { kind, name, value, at: from } of parts) {
    if (kind === 'call') fromCall(value, offset + from, at, note);
    else if (COLOUR_PROPERTY.test(name) || MAY_PAINT.test(name)) fromValue(/^content$/i.test(name) ? value.replace(STRINGS, blankOut) : value, offset + from, name, at, note);
    else fromOther(value, offset + from, name, at, note, !NAMES_THINGS.test(name));
  }
}
const STRINGS = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g;
const blankOut = (m) => m.replace(/[^\n]/g, ' ');

/** `@include x(...)`, `@return ...`, `@apply ...`: a word here may name something else, so it is a doubt. */
function fromCall(value, from, at, note) {
  if (/^\s*@apply\b/.test(value)) {
    for (const m of value.matchAll(TAILWIND)) note.tailwind(m, at(from + m.index));
    for (const a of arbitraryClasses(value)) fromOther(a.value, from + a.at, a.utility, at, note, false);
    return;
  }
  fromOther(value, from, 'value', at, note, true);
}
/** A value whose property says nothing of colours: codes and functions count, a word is a doubt when `words` says so. */
function fromOther(value, from, name, at, note, words) {
  const plain = value.replace(STRINGS, blankOut);
  const mark = { ...note, colour: (c, line, n, word) => { if (!word) note.colour(c, line, n); else if (words) note.unread('word that is also a colour name', line, `${name}: ${word}`); }, system: () => {} };
  fromValue(plain, from, name, at, mark);
}

/** The colours of a picture written in place; it takes the line of the address. */
function fromAddress(address, line, note) {
  const m = /^\s*["']?data:image\/svg\+xml([^,]*),([\s\S]*?)["']?\s*$/i.exec(address);
  if (!m) return;
  try { fromPage(/;base64/i.test(m[1]) ? Buffer.from(m[2], 'base64').toString('utf8') : decodeURIComponent(m[2].replace(/%(?![0-9a-f]{2})/gi, '%25')), () => line, note); } catch { note.unread('picture written in place that could not be decoded', line, 'data:image/svg+xml'); }
}

/** One value: its colours, the variables it uses and what is computed. */
function fromValue(value, from, name, at, note) {
  let rest = value.replace(/\burl\(((?:"[^"]*"|'[^']*'|[^)"'])*)\)/gi, (m, address, i) => { fromAddress(address, at(from + i), note); return blankOut(m); });
  const sum = SUM.exec(rest);
  if (sum) note.unread('computed colour or another colour space', at(from + sum.index), rest.trim().slice(0, 50));
  for (const re of [FUNCTION, HEX]) rest = rest.replace(re, (literal, i) => { const c = readable(literal); if (c) note.colour(c, at(from + i), name); else note.unread('computed colour or another colour space', at(from + i), literal); return ' '.repeat(literal.length); });
  const computed = COMPUTED.exec(rest);
  if (computed && !/^filter$|^backdrop-filter$|^--?[\w-]*font|url/i.test(name)) note.unread('computed colour or another colour space', at(from + computed.index), value.trim().slice(0, 50));
  for (const v of rest.matchAll(/var\(\s*(--[\w-]+)|(?<![\w-])([$@][\w-]+)/g)) note.uses(v[1] ?? v[2], at(from + v.index), name);
  const quoted = rest.replace(STRINGS, blankOut);
  for (const word of rest.matchAll(/(?<![\w$@.-])[a-z]{3,}(?![\w(-]|["']?\s*:)/gi)) { // a word before a colon is the key of a map
    const c = named(word[0]);
    if (c && quoted[word.index] === ' ') note.unread('word that is also a colour name', at(from + word.index), `${name}: ${word[0]}`);
    else if (c) note.colour(c, at(from + word.index), name, word[0]);
  }
  if (!/^--|^[$@]/.test(name)) for (const m of rest.matchAll(SYSTEM)) note.system(m[0], at(from + m.index));
}
const named = (word) => (/^[a-z]{3,}$/i.test(word) && !/^(transparent|currentcolor|inherit|none)$/i.test(word) ? readable(word.toLowerCase()) : null);

const ONLY_COLOUR = /colou?r$|^(fill|stroke)$/i;
/** Styles bound to an expression. One that comes whole from a variable is read where that variable is written. */
function fromBound(found, at, note, filledIn = false) {
  for (const { prop, value, at: from } of found) {
    const name = prop?.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    if (!name || !COLOUR_PROPERTY.test(name) || (value === HOLE && !filledIn)) continue;
    if (value.includes(HOLE) && (/\b(rgba?|hsla?|oklch|oklab|color)\(|#/i.test(value) || ONLY_COLOUR.test(name))) { note.unread('computed colour or another colour space', at(from), `${name}: ${value.replaceAll(HOLE, '...').replace(/\s+/g, ' ')}`); continue; }
    fromValue(value.replaceAll(HOLE, ' '), from, name, at, note);
  }
}

const PAINTS = /^(?:fill|stroke|stop-color|flood-color|lighting-color|solid-color|bgcolor|color|bordercolor(?:light|dark)?)$/;
const PAINTS_BODY = /^(?:text|link|vlink|alink)$/;
const WORDS_ONLY = /^(?:id|class|href|xlink:href|src|srcset|for|title|alt|name|content|placeholder|d|points|transform|viewbox|integrity|aria-[\w-]+)$/;
/** A page or a picture with no program in it: every tag, every attribute, every stylesheet. */
function fromPage(text, at, note) {
  const clean = text.replace(/<!--[\s\S]*?-->/g, blankOut).replace(/<!\[CDATA\[|\]\]>/g, blankOut);
  for (const m of clean.matchAll(/(<style\b[^>]*>)([\s\S]*?)<\/style>/gi)) fromStyle(blank(m[2], { line: false }), at, note, m.index + m[1].length, true);
  for (const tag of tagsOf(clean)) {
    const get = (n) => tag.attributes.find((a) => a.name === n)?.value ?? '';
    if (holdsData(tag)) { const s = clean.indexOf('>', tag.at) + 1; fromData(clean.slice(s, clean.indexOf('</script', s)), knownBy((i) => at(s + i), note)); }
    const moves = PAINTS.test(get('attributename').toLowerCase()) && /^(animate|set)/.test(tag.name);
    for (const { name, value, at: i } of tag.attributes) {
      const old = /^[0-9a-f]{6}$/i.test(value) ? readable(`#${value}`) : null; // HTML 4 let people leave the # out
      if (name === 'style') fromStyle(value, at, note, i);
      else if (PAINTS.test(name) || (tag.name === 'body' && PAINTS_BODY.test(name)) || (name === 'value' && get('type').toLowerCase() === 'color') || (moves && /^(values|from|to|by)$/.test(name))) { if (old) note.colour(old, at(i), name); else fromValue(value, i, name, at, note); }
      else if (name === 'content' && /^(theme-color|msapplication-tilecolor)$/i.test(get('name'))) fromValue(value, i, 'theme-color', at, note);
      else if (/^(src|href|xlink:href)$/.test(name)) fromAddress(value, at(i), note);
      else if (!WORDS_ONLY.test(name)) fromText(value, i, name, false, at, note);
    }
  }
}

function fromMarkup(text, at, note) {
  const clean = text.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
  fromBound(boundInMarkup(clean).found, at, note);
  const front = /^(---\r?\n)([\s\S]*?)\n---/.exec(clean); // the code of an Astro page
  if (front) fromScript(front[2], (i) => at(front[1].length + i), note);
  for (const m of clean.matchAll(/(<style\b[^>]*>)([\s\S]*?)<\/style>/gi)) {
    if (/lang=["'](?:stylus|sass)\b/i.test(m[1])) { note.unread('Stylus or indented Sass', at(m.index), m[1]); continue; }
    fromStyle(blank(m[2], { line: /lang=/.test(m[1]) }), at, note, m.index + m[1].length);
  }
  for (const m of clean.matchAll(/(?<![\w:\]-])style\s*=\s*("|')([\s\S]*?)\1/g)) { const from = m.index + m[0].length - m[2].length - 1; if (/\{|<[%?]/.test(m[2])) fromBound(declarationsIn(m[2], from), at, note, true); else fromStyle(m[2], at, note, from); }
  // Attributes that hold a colour: those of SVG, the old ones of HTML and the colour of the browser's bar.
  for (const m of clean.matchAll(/\s(fill|stroke|stop-color|flood-color|lighting-color|bgcolor|color)\s*=\s*(["'])([^"'{}<$]*)\2/gi)) fromValue(m[3], m.index + m[0].length - m[3].length - 1, m[1].toLowerCase(), at, note);
  for (const m of clean.matchAll(/<meta\b[^>]*name\s*=\s*["']?theme-color[^>]*>/gi)) { const c = /content\s*=\s*["']([^"']+)/i.exec(m[0]); if (c) fromValue(c[1], m.index + c.index, 'theme-color', at, note); }
  const code = [/(<script\b(?![^>]*\bsrc=)[^>]*>)([\s\S]*?)<\/script>/gi, /(<\?(?:php|=)?)([\s\S]*?)(?:\?>|$)/gi, /(<%[=-]?)([\s\S]*?)%>/g, /(\{%-?)([\s\S]*?)%\}/g];
  for (const re of code) for (const m of clean.matchAll(re)) if (!/^<\?xml/i.test(m[0])) fromScript(m[2], (i) => at(m.index + m[1].length + i), note);
}

/** The nearest `key:` before a value: `primary`, or `error` for `error: { main: '#d32f2f' }`. */
const keyBefore = (text, i) => [...text.slice(Math.max(0, i - 160), i).matchAll(/["']?([\w-]+)["']?\s*:/g)].slice(-3).map((m) => m[1]).join('-') || 'value';

/** The names of the objects that a place stands in: `theme-palette` in `theme = { palette: { x: 'red' } }`. */
function objectsAround(text, i) {
  const names = [];
  for (let k = i - 1, depth = 0; k >= Math.max(0, i - 3000); k -= 1) {
    if (text[k] === '}') depth += 1;
    else if (text[k] === '{' && (depth -= 1) < 0) { depth = 0; names.push(/([\w$-]+)["']?\s*[:=(]\s*[[(]?\s*$/.exec(text.slice(Math.max(0, k - 60), k))?.[1] ?? ''); }
  }
  return names.join('-');
}

/** Whole colours in a longer string, such as a gradient in a constant. Six or eight digits: `#1234` may be an issue. */
function inside(value, from, name, at, note) {
  for (const m of value.matchAll(/(?<![\w/&#?=-])#(?:[0-9a-f]{8}|[0-9a-f]{6})(?![\w-])|\b(?:rgba?|hsla?|oklch|oklab)\((?:[^()]|\([^()]*\))*\)/gi)) { const c = readable(m[0]); if (c) note.colour(c, at(from + m.index), name); else note.unread('computed colour or another colour space', at(from + m.index), m[0]); }
}

/** Words of a CSS value that are no colour. A string with any other word is a sentence, or a name of something. */
const CSS_WORDS = /^(?:solid|dashed|dotted|double|groove|ridge|inset|outset|none|auto|hidden|thin|medium|thick|to|top|right|bottom|left|center|at|circle|ellipse|(?:closest|farthest)-(?:side|corner)|from|in|srgb|srgb-linear|oklab|oklch|lab|lch|hsl|hwb|xyz|display-p3|shorter|longer|increasing|decreasing|hue|(?:no-)?repeat|repeat-[xy]|round|space|fixed|local|scroll|cover|contain|(?:border|padding|content)-box|text|important|currentcolor|transparent|inherit|initial|unset|revert)$/i;
const isValue = (value) => value.replace(/\burl\([^)]*\)/gi, ' ').replace(HEX, ' ').replace(/[\w-]+\(|[(),/!%]/g, ' ').split(/\s+/).filter(Boolean).every((w) => /^(?:[+-]?(?:\d+\.?\d*|\.\d+)[a-z]*|--[\w-]+)$/i.test(w) || CSS_WORDS.test(w) || named(w));
/** An address or the name of a file: a word in it is no colour. */
const isPlace = (value) => /^(?:\.{0,2}\/|[a-z][a-z+.-]*:\/\/|@[\w-]+\/)\S*$|^[^\s()]+\.[a-z]\w*$/i.test(value.trim());

/**
 * A longer string in data or in an attribute. It is read as a value of CSS when its name says colour, or it draws a gradient, and
 * every word is one of CSS. In any other string the whole codes count, and what may be a colour is a doubt.
 */
function fromText(value, from, name, says, at, note) {
  const ofThings = NAMES_THINGS.test(name.split('-').at(-1));
  if (((says && !ofThings) || /gradient\(/i.test(value)) && isValue(value)) { fromValue(value, from, name, at, note); return; }
  for (const m of value.matchAll(/\burl\(([^)]*)\)/gi)) fromAddress(m[1], at(from + m.index), note);
  for (const m of value.matchAll(TAILWIND)) note.tailwind(m, at(from));
  inside(value, from, name, at, note);
  if (isPlace(value)) return;
  const doubt = (what, i, text) => note.unread(what, at(from + i), `${name}: ${text}`);
  const rest = value.replace(/\burl\([^)]*\)/gi, blankOut).replace(FUNCTION, blankOut);
  const computed = COMPUTED.exec(rest);
  if (computed) doubt('computed colour or another colour space', computed.index, value.slice(0, 50));
  for (const m of rest.matchAll(/(?<![\w/&#?=-])#[0-9a-f]{3,4}(?![\w-])/gi)) doubt('code that may be a colour', m.index, m[0]);
  for (const m of rest.matchAll(/(?<![\w$@.-])[a-z]{3,}(?![\w(-])/gi)) if (named(m[0])) doubt('word that is also a colour name', m.index, m[0]);
}

function fromScript(text, at, note) {
  const whole = blank(text, { line: true });
  const { found, inner, spans } = boundInScript(whole);
  fromBound(found, at, note);
  for (const { kind, text: part, at: from } of inner) (kind === 'style' ? (t, a, n) => fromStyle(blank(t, { line: false }), a, n) : fromMarkup)(part, (i) => at(from + i), note);
  const clean = without(whole, [...spans, ...inner.map((i) => [i.at, i.at + i.text.length])]);
  for (const m of clean.matchAll(/(["'])((?:\\.|(?!\1)[^\\\n])*)\1/g)) {
    const [, , value] = m;
    const from = m.index + 1;
    if (/^#[0-9a-f]{3,8}$/i.test(value) || /^(?:rgba?|hsla?|oklch|oklab)\([^]*\)$/i.test(value)) {
      const c = readable(value);
      if (c) note.colour(c, at(from), keyBefore(clean, m.index)); else if (/\(/.test(value)) note.unread('computed colour or another colour space', at(from), value);
      continue;
    }
    const key = /([\w$-]+)["']?\s*[:=]\s*\{?\s*$/.exec(clean.slice(Math.max(0, m.index - 60), m.index))?.[1];
    if (!key || (!named(value) && !COLOUR_PROPERTY.test(key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)))) { (/gradient\(/i.test(value) && isValue(value) ? fromValue : inside)(value, from, key ?? 'value', at, note); continue; }
    if (named(value)) { if (COLOUR_KEY.test(key) || COLOUR_KEY.test(objectsAround(clean, m.index))) note.colour(named(value), at(from), key); else note.unread('word that is also a colour name', at(from), `${key}: ${value}`); continue; }
    if (COLOUR_PROPERTY.test(key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)) && !/^[$-]/.test(key)) fromValue(value, from, key, at, note);
  }
  for (const m of clean.matchAll(/([\w$-]*colou?r[\w$-]*)["']?\s*[:=]\s*(0x[0-9a-f]{6})\b/gi)) note.unread('colour written as a number', at(m.index), `${m[1]}: ${m[2]}`);
  for (const m of clean.matchAll(/`((?:\\.|[^`\\])*)`/g)) { if (/[\w-]+\s*:\s*[^;`]+;/.test(m[1])) fromStyle(m[1], at, note, m.index + 1); else inside(m[1], m.index + 1, 'value', at, note); }
}

const fromAndroid = (text, at, note) => { for (const m of text.matchAll(/<color\s+name="([^"]+)"\s*>\s*(#[0-9a-f]{3,8})\s*</gi)) {
  const h = m[2].slice(1); // Android writes the opacity first
  const c = readable(h.length === 8 ? `#${h.slice(2)}${h.slice(0, 2)}` : h.length === 4 ? `#${h.slice(1)}${h[0]}` : m[2]);
  if (c) note.colour(c, at(m.index), m[1]); } };
/** Finds `Color(0x...)` first and looks back for its name: the other way round is slow on a long file. */
const fromFlutter = (text, at, note) => { const clean = blank(text, { line: true }); for (const m of clean.matchAll(/\bColor\(\s*0x([0-9a-f]{8})\s*\)/gi)) note.colour(readable(`#${m[1].slice(2)}${m[1].slice(0, 2)}`), at(m.index), /(\w+)\s*[=:]\s*(?:const\s+)?$/.exec(clean.slice(Math.max(0, m.index - 80), m.index))?.[1] ?? 'value'); };

function fromColourSet(text, file, note) {
  const part = (v) => (/^0x/i.test(v) ? parseInt(v, 16) : /\./.test(v) ? Number(v) * 255 : Number(v));
  for (const { color } of JSON.parse(text).colors ?? []) {
    if (!color?.components) { if (color) note.unread('colour that the platform decides', 1, color.reference ?? JSON.stringify(color)); continue; }
    const { red, green, blue, alpha = '1' } = color.components;
    if (color['color-space'] !== 'srgb' || [red, green, blue].some((v) => v === undefined)) { note.unread('computed colour or another colour space', 1, `${color['color-space']}`); continue; }
    note.colour({ hex: toHex([red, green, blue].map(part)), alpha: Number(alpha) }, 1, path.basename(path.dirname(file), '.colorset'));
  }
}
/** What `fromData` needs to know of colours. */
const knownBy = (at, note) => ({ readable, named, colour: (c, i, name) => note.colour(c, at(i), name), doubt: (what, i, value) => note.unread(what, at(i), value), inside: (value, i, name, says) => fromText(value, i, name, says, at, note) });
function fromJson(text, at, note) {
  const clean = blank(text, { line: true });
  JSON.parse(clean.replace(/^\uFEFF/, '').replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, '$1')); // comments and a last comma are allowed; anything else is said
  fromData(clean, knownBy(at, note));
}

/** `{ read, whole }` of one file: how it is read, and whether its text is one that this script reads whole. Null when it has no reader. */
function readerOf(file) {
  const ext = path.extname(file).toLowerCase();
  if (STYLE.has(ext)) return { read: (t, at, note) => fromStyle(blank(t, { line: ext !== '.css' }), at, note, 0, true), whole: () => true };
  if (/\.colorset\/Contents\.json$/.test(file)) return { read: (t, at, note) => fromColourSet(t, file, note), whole: () => true };
  if (ext === '.json' || ext === '.jsonc' || ext === '.webmanifest') return { read: fromJson, whole: () => true };
  if (['.html', '.htm', '.xhtml', '.svg'].includes(ext)) return { read: (t, at, note) => (hasProgram(t) ? fromMarkup : fromPage)(t, at, note), whole: (t) => !hasProgram(t) };
  if (MARKUP.has(ext)) return { read: fromMarkup, whole: () => false };
  if (SCRIPTS.has(ext)) return { read(t, at, note) { const clean = blank(t, { line: true }); if (isData(clean)) fromData(clean, knownBy(at, note)); else fromScript(t, at, note); }, whole: (t) => isData(blank(t, { line: true })) };
  if (ext === '.dart') return { read: fromFlutter, whole: () => false };
  if (ext === '.sass') return { read: (t, at, note) => inside(blank(t, { line: true }), 0, 'value', at, note), whole: () => false };
  if (ext === '.xml' && /(^|\/)res\/values[^/]*\//.test(file)) return { read: fromAndroid, whole: isColourList };
  return null;
}

/** Everything the folder says about colour. */
export function extract(root, { exclude = [], json = '' } = {}) {
  const drop = exclude.map(pathMatcher);
  const colours = new Map(); const names = new Map(); const references = []; const unread = new Map(); const left = {}; const classes = []; const parts = new Map(); const system = [];
  const project = projectFolders(root);
  const own = json ? path.relative(root, path.resolve(json)).split(path.sep).join('/') : null; // written by the last run
  const { files, closed } = listFiles(root);
  const say = (what, where, text) => unread.set(what, [...(unread.get(what) ?? []), text ? `${text} at ${where}` : where]);
  closed.forEach((dir) => say('folder that could not be opened', dir));
  let read = 0;
  const strange = strangers({ maxBytes: MAX_BYTES });
  for (const file of files.sort()) {
    const ext = path.extname(file).toLowerCase();
    const reader = readerOf(file);
    if (project.excluded(file)) continue;
    const skip = file === own ? 'report of this check' : leftOut(file, { drop });
    if (skip) { left[skip] = (left[skip] ?? 0) + 1; continue; }
    const full = path.join(root, file);
    let text;
    try {
      const stat = lstatSync(full);
      const odd = strangeEntry(root, file, stat, files);
      if (odd) say(odd, file.replace(/\/$/, ''));
      if (!stat.isFile()) continue;
      if (!reader) { strange.meet(root, file, stat.size); continue; }
      if (stat.size > MAX_BYTES) { say('file over 2 MB', file); continue; }
      text = readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
    } catch (e) { if (e.code !== 'ENOENT') say('file that could not be opened', file); continue; }
    if (text.includes('\0')) { say(NUL, file); continue; }
    read += 1;
    if (!reader.whole(text)) parts.set(partName(ext), [...(parts.get(partName(ext)) ?? []), file]);
    const at = lineCounter(text);
    const note = {
      colour({ hex, alpha }, line, name) {
        const known = colours.get(hex) ?? { hex, uses: [], roles: new Set(), alphas: new Set() };
        known.uses.push({ file, line, name });
        rolesOf(name).forEach((r) => known.roles.add(r));
        known.alphas.add(alpha);
        colours.set(hex, known);
        if (/^(--|[$@])/.test(name)) names.set(name, [...(names.get(name) ?? []), hex]);
      },
      uses(name, line, property) { references.push({ name, file, line, property }); },
      unread(what, line, value) { say(what, `${file}:${line}`, value); },
      system(word, line) { system.push(`${word} at ${file}:${line}`); },
      tailwind(m, line) { classes.push({ file, line, text: m[0], name: `--color-${m[1]}` }); },
    };
    try { reader.read(text, at, note); } catch (e) { say('file that could not be understood', `${file} (${e.message.slice(0, 60)})`); }
    if (MARKUP.has(ext) || SCRIPTS.has(ext)) for (const a of arbitraryClasses(text)) for (const re of [HEX, FUNCTION]) for (const l of a.value.matchAll(re)) { const c = readable(l[0]); if (c) note.colour(c, at(a.at), a.utility); else note.unread('computed colour or another colour space', at(a.at), a.text); }
    if (MARKUP.has(ext) || /\.[jt]sx$/.test(file)) for (const m of text.matchAll(TAILWIND)) classes.push({ file, line: at(m.index), text: m[0], name: `--color-${m[1]}` });
  }
  const usedThrough = (list) => { for (const r of list) for (const hex of new Set(names.get(r.name) ?? [])) { const c = colours.get(hex); c.uses.push({ file: r.file, line: r.line, name: r.property, through: r.name }); rolesOf(r.property).forEach((x) => c.roles.add(x)); } };
  usedThrough(references);
  usedThrough(classes.filter((c) => names.has(c.name)).map((c) => ({ ...c, property: { bg: 'background', text: 'color', border: 'border' }[c.text.split('-')[0]] ?? 'fill' })));
  for (const c of classes.filter((x) => !names.has(x.name))) say("colour of Tailwind's own palette, which is not in this folder", `${c.file}:${c.line}`, c.text);
  const list = [...colours.values()].map((c) => ({ hex: c.hex, uses: c.uses.toSorted((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line)), roles: [...c.roles].sort(), alphas: [...c.alphas].sort() }))
    .toSorted((a, b) => b.uses.length - a.uses.length || (a.hex < b.hex ? -1 : 1));
  for (const [kind, files] of parts) unread.set(`${kind}, read only in part`, files);
  for (const [kind, files] of strange.unread()) unread.set(kind, [...(unread.get(kind) ?? []), ...files]);
  return { read, left, unopened: strange.quiet, colours: list, groups: group(list), unread: Object.fromEntries(unread), noReader: Object.fromEntries(strange.unnoticed()), excludedByProject: project.report(), excludedLine: project.line(), system };
}

/** Colours closer than NEAR, under the most used of them. */
function group(list) {
  const groups = [];
  for (const { hex } of list) {
    const home = groups.find((g) => separation(g[0], hex) < NEAR);
    if (home) home.push(hex); else groups.push([hex]);
  }
  return groups.filter((g) => g.length > 1);
}

const some = (list, max = SHOWN) => `${list.slice(0, max).join(', ')}${list.length > max ? ` and ${list.length - max} more` : ''}`;
function print(r) {
  console.log(flat(`Read ${r.read} files that may hold a colour: ${r.colours.length} distinct colours.${Object.keys(r.left).length ? ` Left out: ${Object.entries(r.left).map(([k, n]) => `${n} ${k}`).join(', ')}.` : ''}`));
  if (Object.keys(r.unopened).length) console.log(flat(`Not opened, because such a file styles nothing: ${countsOf(r.unopened)}.`));
  if (r.excludedLine) console.log(flat(`${r.excludedLine}.`));
  for (const c of r.colours) console.log(flat(`${c.hex}  ${c.uses.length} use(s)  ${c.roles.join(', ') || 'role not clear'}  ${some(c.uses.map((u) => `${u.file}:${u.line}${u.through ? ` (${u.through})` : ''}`))}`));
  for (const g of r.groups) console.log(flat(`SAME INTENT?  ${g.join(', ')}: closer than ${NEAR} in OKLab. Ask which one is meant; do not pick in silence`));
  for (const [what, places] of Object.entries(r.unread)) console.error(flat(`NOT READ  ${what}: ${some(places)}`));
  if (r.system.length) console.log(flat(`System colours, which the browser of each person decides: ${some(r.system)}`));
  if (Object.keys(r.noReader).length) console.log(flat(unnoticedLine(Object.entries(r.noReader))));
  if (!r.colours.length) console.error('NOT READ  no colour was found in this folder');
  if (Object.keys(r.unread).length) console.log('A file that is NOT READ may hold colours that are not listed: look at it. If no interface is written in its folder, name the folder in architecture.foldersWithoutInterface of .emberdoor/config.json.');
  console.log('A role is read from a name or a property. Colours inside pictures are not read, except SVG.');
}

function main(argv) {
  try {
    const o = parseOptions(argv.slice(2), { values: { json: '' }, lists: ['exclude'] });
    const root = path.resolve(o.rest[0] ?? '.');
    const wrong = rootProblem(root);
    if (wrong) throw new Error(wrong);
    const report = extract(root, o);
    print(report);
    if (o.json) writeFileSync(o.json, `${JSON.stringify(report, null, 2)}\n`);
    return report.colours.length && !Object.keys(report.unread).length ? 0 : 2;
  } catch (e) {
    console.error(flat(`could not measure: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
