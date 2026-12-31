#!/usr/bin/env node
// Emberdoor: lists every colour a repository already uses, with each place, before anybody makes a new palette.
// Apache-2.0. Node >= 22, standard library only. Reads files, changes none.
//
// Usage: node extract-colours.mjs [folder] [--exclude <path>]... [--json report.json]
//
// Read: CSS, SCSS, Sass, Less, PostCSS; SVG; the styles, attributes and scripts of HTML, Vue, Svelte and Astro files and of
// server templates (PHP, ERB, Twig, Jinja, Handlebars, Razor and others); JavaScript and TypeScript (a Tailwind theme, a
// theme object, styles in a template); classes such as `bg-[#ff0000]`; design-token JSON and other JSON with a colour in it; Android
// colour resources, Apple colour sets, Flutter `Color(0x...)`. Styles bound to an expression are read in every branch
// (`[ngStyle]`, `:style`, `style:color`, `style={{ }}`). This list is closed: every other file is named. It is NOT READ, exit 2,
// when a colour is noticed in it or its kind draws (Stylus, Pug, XAML); a Dockerfile with no colour is named and no more.
// So are a repository inside this one and a link to a place that is not read. Documents, pictures and fonts are counted, and
// so are files with secrets, which are not opened. Leave a folder or a kind out on purpose with --exclude ('*.py').
//
// Exit codes: 0 every file in which a colour was noticed was read; 2 a part was not, or there was no colour at all.

import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { isMain, parseCssColor } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { leftOut, listFiles, parseOptions, pathMatcher, rootProblem, strangeEntry } from '../../find-existing-code/scripts/sources.mjs';
import { arbitraryClasses } from '../../design-tokens/scripts/tailwind-classes.mjs';
import { boundInMarkup, boundInScript, declarationsIn, HOLE, without } from './bound-styles.mjs';
import { countsOf, strangers, unnoticedLine } from './file-kinds.mjs';
import { separation, toHex } from './palette-color.mjs';

const NEAR = 0.02; // Emberdoor's judgement: two colours this close in OKLab were meant to be one
const MAX_BYTES = 2 * 1024 * 1024;
const SHOWN = 6;
const STYLE = new Set(['.css', '.scss', '.sass', '.less', '.pcss', '.postcss']);
/** Pages that a server fills in: read like HTML, with the code between their marks read like a script. */
export const TEMPLATES = ['.php', '.phtml', '.erb', '.ejs', '.twig', '.jinja', '.jinja2', '.j2', '.njk', '.liquid', '.hbs', '.handlebars', '.mustache', '.cshtml', '.razor', '.jsp', '.ftl', '.tpl', '.heex', '.leex'];
const MARKUP = new Set(['.html', '.htm', '.xhtml', '.vue', '.svelte', '.astro', '.svg', ...TEMPLATES]);
const SCRIPTS = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx']);
export const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;
export const FUNCTION = /\b(?:rgba?|hsla?|oklch|oklab)\((?:[^()]|\((?:[^()])*\))*\)/gi;
const COMPUTED = /\b(?:color-mix|color|lab|lch|hwb|darken|lighten|saturate|desaturate|fade|mix|tint|shade|scale-color|adjust-color|adjust-hue|color\.(?:adjust|scale|change|mix)|theme)\(/i;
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

/** Colours, uses of variables and computed values in a text of declarations. `offset` is where the text starts in the file. */
function fromStyle(text, at, note, offset = 0) {
  for (const m of text.matchAll(/([$@]?-{0,2}[a-zA-Z_][\w-]*)\s*:\s*([^;{}\n]+(?:\n(?!\s*[\w$@-]+\s*:)[^;{}]*)?)/g)) {
    const [, name, value] = m;
    if (!COLOUR_PROPERTY.test(name)) continue;
    fromValue(value, offset + m.index + m[0].length - value.length, name, at, note);
  }
}

/** One value: its colours, the variables it uses and what is computed. */
function fromValue(value, from, name, at, note) {
  let rest = value;
  for (const re of [FUNCTION, HEX]) rest = rest.replace(re, (literal, i) => { const c = readable(literal); if (c) note.colour(c, at(from + i), name); else note.unread('computed colour or another colour space', at(from + i), literal); return ' '.repeat(literal.length); });
  const computed = COMPUTED.exec(rest);
  if (computed && !/^--?[\w-]*font|url/i.test(name)) note.unread('computed colour or another colour space', at(from + computed.index), value.trim().slice(0, 50));
  for (const v of rest.matchAll(/var\(\s*(--[\w-]+)|(?<![\w-])([$@][\w-]+)/g)) note.uses(v[1] ?? v[2], at(from + v.index), name);
  for (const word of rest.matchAll(/(?<![\w$@.-])[a-z]{3,}(?![\w(-])/gi)) { const c = named(word[0]); if (c) note.colour(c, at(from + word.index), name); }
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

function fromMarkup(text, at, note) {
  const clean = text.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
  fromBound(boundInMarkup(clean).found, at, note);
  const front = /^(---\r?\n)([\s\S]*?)\n---/.exec(clean); // the code of an Astro page
  if (front) fromScript(front[2], (i) => at(front[1].length + i), note);
  for (const m of clean.matchAll(/(<style\b[^>]*>)([\s\S]*?)<\/style>/gi)) {
    if (/lang=["']stylus/i.test(m[1])) { note.unread('Stylus', at(m.index), '<style lang="stylus">'); continue; }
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

/** Words that are a colour and also something else count only where a name says that a colour stands here. */
const COLOUR_KEY = /colou?r|palette|theme|background|\bbg|fill|stroke|border|outline|shadow|surface|\bink\b|accent|brand|primary|secondary|gradient/i;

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
    if (!key || (!named(value) && !COLOUR_PROPERTY.test(key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)))) { inside(value, from, key ?? 'value', at, note); continue; }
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
    if (!color?.components) continue;
    const { red, green, blue, alpha = '1' } = color.components;
    if (color['color-space'] !== 'srgb' || [red, green, blue].some((v) => v === undefined)) { note.unread('computed colour or another colour space', 1, `${color['color-space']}`); continue; }
    note.colour({ hex: toHex([red, green, blue].map(part)), alpha: Number(alpha) }, 1, path.basename(path.dirname(file), '.colorset'));
  }
}
const fromTokens = (text, at, note) => { for (const m of text.matchAll(/"([\w$-]+)"\s*:\s*"(#[0-9a-f]{3,8}|(?:rgba?|hsla?|oklch|oklab)\([^"]*\))"/gi)) { const c = readable(m[2]); if (c) note.colour(c, at(m.index), m[1].startsWith('$') ? keyBefore(text, m.index) : m[1]); } };

/** Any other JSON: only whole strings of six or eight digits, because `"#1234"` may be the number of an issue. */
const fromJson = (text, at, note) => { for (const m of text.matchAll(/"(#(?:[0-9a-f]{6}|[0-9a-f]{8}))"/gi)) note.colour(readable(m[1]), at(m.index), keyBefore(text, m.index)); };

/** The reader of one file, or null when it is no place for colours. */
function readerOf(file) {
  const ext = path.extname(file).toLowerCase();
  if (STYLE.has(ext)) return (t, at, note) => fromStyle(blank(t, { line: ext !== '.css' }), at, note);
  if (MARKUP.has(ext)) return fromMarkup;
  if (SCRIPTS.has(ext)) return fromScript;
  if (ext === '.dart') return fromFlutter;
  if (/\.colorset\/Contents\.json$/.test(file)) return (t, at, note) => fromColourSet(t, file, note);
  if (ext === '.xml' && /(^|\/)res\/values[^/]*\//.test(file)) return fromAndroid;
  if (ext === '.json' && /(token|theme|colou?r|palette)[^/]*\.json$/i.test(file)) return fromTokens;
  return null;
}

/** Everything the folder says about colour. */
export function extract(root, { exclude = [] } = {}) {
  const drop = exclude.map(pathMatcher);
  const colours = new Map(); const names = new Map(); const references = []; const unread = new Map(); const left = {}; const classes = [];
  const { files, closed } = listFiles(root);
  const say = (what, where, text) => unread.set(what, [...(unread.get(what) ?? []), text ? `${text} at ${where}` : where]);
  closed.forEach((dir) => say('folder that could not be opened', dir));
  let read = 0;
  const strange = strangers({ maxBytes: MAX_BYTES });
  for (const file of files.sort()) {
    const ext = path.extname(file).toLowerCase();
    const reader = readerOf(file) ?? (ext === '.json' || ext === '.webmanifest' ? fromJson : null);
    const skip = leftOut(file, { drop });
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
    read += 1;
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
    };
    try { reader(text, at, note); } catch (e) { say('file that could not be understood', `${file} (${e.message.slice(0, 60)})`); }
    if (MARKUP.has(ext) || SCRIPTS.has(ext)) for (const a of arbitraryClasses(text)) for (const re of [HEX, FUNCTION]) for (const l of a.value.matchAll(re)) { const c = readable(l[0]); if (c) note.colour(c, at(a.at), a.utility); else note.unread('computed colour or another colour space', at(a.at), a.text); }
    if (MARKUP.has(ext) || /\.[jt]sx$/.test(file)) for (const m of text.matchAll(TAILWIND)) classes.push({ file, line: at(m.index), text: m[0], name: `--color-${m[1]}` });
  }
  const usedThrough = (list) => { for (const r of list) for (const hex of new Set(names.get(r.name) ?? [])) { const c = colours.get(hex); c.uses.push({ file: r.file, line: r.line, name: r.property, through: r.name }); rolesOf(r.property).forEach((x) => c.roles.add(x)); } };
  usedThrough(references);
  usedThrough(classes.filter((c) => names.has(c.name)).map((c) => ({ ...c, property: { bg: 'background', text: 'color', border: 'border' }[c.text.split('-')[0]] ?? 'fill' })));
  for (const c of classes.filter((x) => !names.has(x.name))) say("colour of Tailwind's own palette, which is not in this folder", `${c.file}:${c.line}`, c.text);
  const list = [...colours.values()].map((c) => ({ hex: c.hex, uses: c.uses.toSorted((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line)), roles: [...c.roles].sort(), alphas: [...c.alphas].sort() }))
    .toSorted((a, b) => b.uses.length - a.uses.length || (a.hex < b.hex ? -1 : 1));
  for (const [kind, files] of strange.unread()) unread.set(kind, files);
  return { read, left, unopened: strange.quiet, colours: list, groups: group(list), unread: Object.fromEntries(unread), noReader: Object.fromEntries(strange.unnoticed()) };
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
  console.log(`Read ${r.read} files that may hold a colour: ${r.colours.length} distinct colours.${Object.keys(r.left).length ? ` Left out: ${Object.entries(r.left).map(([k, n]) => `${n} ${k}`).join(', ')}.` : ''}`);
  if (Object.keys(r.unopened).length) console.log(`Not opened, because such a file styles nothing: ${countsOf(r.unopened)}.`);
  for (const c of r.colours) console.log(`${c.hex}  ${c.uses.length} use(s)  ${c.roles.join(', ') || 'role not clear'}  ${some(c.uses.map((u) => `${u.file}:${u.line}${u.through ? ` (${u.through})` : ''}`))}`);
  for (const g of r.groups) console.log(`SAME INTENT?  ${g.join(', ')}: closer than ${NEAR} in OKLab. Ask which one is meant; do not pick in silence`);
  for (const [what, places] of Object.entries(r.unread)) console.error(`NOT READ  ${what}: ${some(places)}`);
  if (Object.keys(r.noReader).length) console.log(unnoticedLine(Object.entries(r.noReader)));
  if (!r.colours.length) console.error('NOT READ  no colour was found in this folder');
  console.log('A role is read from a name or a property. In code only values in quotes are seen, not a colour that is put together while the program runs. Colours inside pictures are not read, except SVG.');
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
    console.error(`could not measure: ${e.message}`);
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
