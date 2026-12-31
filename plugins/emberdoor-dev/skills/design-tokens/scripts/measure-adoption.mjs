#!/usr/bin/env node
// Emberdoor: how much of a project's styling uses tokens? One rate for each of five categories.
// Apache-2.0. Node >= 22, standard library only. Reads files, changes none.
//
// Usage: node measure-adoption.mjs [folder] [--exclude <path>]... [--min colour=90,spacing=90,radius=80,motion=80] [--list <category>]
//
// Counts declarations in CSS, SCSS and Less, in the styles of HTML, Vue, Svelte and Astro files, and in JavaScript and
// TypeScript (styled templates and style objects, also bound in a template: `:style`, `[ngStyle]`, `style:color`). Any
// other kind of file that may draw something is named as NOT READ. A declaration that gives a token (`var(--x)`, `$x`, `@x`,
// `theme.x`) counts for tokens; one that writes a value in place counts as literal. A mixed one counts as literal,
// because the part written in place escapes the theme. A definition of a token is neither. 0, none, auto, inherit,
// currentColor, transparent and percentages are neither: there is nothing to name.
// A class of Tailwind counts too: `p-[13px]` is written in place; `p-4` and `bg-brand-500` take a step of the theme, where
// the project says that it uses Tailwind. A colour class with no step in its name (`bg-brand`) is not counted.
//
// Exit codes: 0 measured, 1 under a limit of --min, 2 nothing could be read, or a part was not.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { extractDeclarations, isMain, parseCssColor } from './check-token-contrast.mjs';
import { blank, lineCounter, TEMPLATES } from '../../design-palette/scripts/extract-colours.mjs';
import { DATA, kindsLine, withNoReader } from '../../design-palette/scripts/file-kinds.mjs';
import { arbitraryClasses, scaleClasses, usesTailwind } from './tailwind-classes.mjs';
import { leftOut, listFiles, parseOptions, pathMatcher, rootProblem } from '../../find-existing-code/scripts/sources.mjs';

export const CATEGORIES = [
  ['colour', /^(color|background(-color|-image)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|outline(-color)?|fill|stroke|caret-color|accent-color|text-decoration-color|column-rule-color)$/],
  ['spacing', /^((margin|padding|inset|scroll-margin|scroll-padding)(-(top|right|bottom|left|block|inline)(-(start|end))?)?|(row-|column-)?gap|top|right|bottom|left)$/],
  ['radius', /^border(-(top|bottom|start|end)-(left|right|start|end))?-radius$/],
  ['shadow', /^(box|text)-shadow$/],
  ['motion', /^(transition|animation)(-(duration|timing-function|delay))?$/],
];
const STYLE = new Set(['.css', '.scss', '.less', '.pcss']);
const MARKUP = new Set(['.html', '.htm', '.xhtml', '.vue', '.svelte', '.astro', ...TEMPLATES]);
const CLASSED = new Set(['.jsx', '.tsx', '.js', '.ts']);
const SCRIPT = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx']);
const TOKEN = /var\(\s*--[\w-]+|(?<![\w-])[$@][\w-]+|\btheme\s*[.([]|\btokens?\s*[.[]|\bprops\.theme\b/;
const LENGTH = /(?<![\w.#-])-?(?!0(?![\d.]))\d*\.?\d+(px|r?em|ch|v[wh]|pt|cm|mm)\b/;
const TIME = /(?<![\w.-])(?!0m?s\b)\d*\.?\d+m?s\b|\bcubic-bezier\(|\bease(-in|-out|-in-out)?\b|\blinear\b/;

const colourIn = (value) => /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch|oklab|hwb|lab|lch|color)\(/i.test(value)
  || (value.match(/[a-z]+/gi) ?? []).some((w) => !/^(transparent|currentcolor)$/i.test(w) && parseCssColor(w.toLowerCase()));
const LITERAL = { colour: colourIn, spacing: (v) => LENGTH.test(v), radius: (v) => LENGTH.test(v), shadow: (v) => LENGTH.test(v), motion: (v) => TIME.test(v) };

/** 'token', 'literal' or null for one declaration in one category. */
export function judgeValue(category, raw) {
  const value = raw.replace(/url\([^)]*\)/gi, ' ');
  // What stands in the fallback of var() is used only when the token is missing.
  const written = value.replace(/var\(\s*--[\w-]+(\s*,(?:[^()]|\([^()]*\))*)?\)/g, ' ').replace(/(?<![\w-])[$@][\w-]+/g, ' ');
  if (LITERAL[category](written)) return 'literal';
  return TOKEN.test(value) ? 'token' : null;
}

const categoryOf = (name, value) => {
  const hit = CATEGORIES.find(([, re]) => re.test(name))?.[0];
  // `border: 1px solid` with no colour says nothing about colour.
  return hit === 'colour' && /^(border|outline|background)/.test(name) && !/color$/.test(name) && judgeValue('colour', value) === 'token' && !/colou?r|bg|background|border|surface|text|brand|accent|theme/i.test(value) ? null : hit;
};

const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const spaces = (m) => m.replace(/[^\n]/g, ' ');

/** Style objects of a script or of a bound attribute. */
function objectsIn(clean, at) {
  return [...clean.matchAll(/(?<![\w$.'"-])['"]?([a-z][A-Za-z-]+)['"]?\s*:\s*('[^'\n]*'|"[^"\n]*"|(?:theme|tokens?|vars)[\w.[\]'"()]*|-?\d+(?:\.\d+)?(?=\s*[,}\n]))/g)]
    .filter((m) => /style|css|sx|theme|className/i.test(clean.slice(Math.max(0, m.index - 600), m.index)))
    .map((m) => ({ name: kebab(m[1]), value: /^-?\d/.test(m[2]) ? (Number(m[2]) ? `${m[2]}px` : '0') : m[2].replace(/^['"]|['"]$/g, ''), line: at(m.index) }));
}

/** `[{ name, value, line }]` for every style declaration of one file. */
export function declarationsOf(file, text) {
  const ext = path.extname(file).toLowerCase();
  const read = (css, line) => extractDeclarations(blank(css, { line }), { lines: true });
  if (STYLE.has(ext)) return read(text, ext !== '.css');
  if (MARKUP.has(ext)) {
    const at = lineCounter(text);
    // Each block on its own: one long text of blanks between them would be slow to read.
    const blocks = [...text.replace(/<!--[\s\S]*?-->/g, spaces).matchAll(/(<style\b[^>]*>)([\s\S]*?)<\/style>/gi)]
      .flatMap((m) => read(m[2], true).map((d) => ({ ...d, line: d.line + at(m.index + m[1].length) - 1 })));
    const inline = [...text.matchAll(/\sstyle\s*=\s*"([^"{]*)"/g)].flatMap((m) => m[1].split(';').map((d) => d.split(/:(.*)/s)).filter((d) => d[1]).map(([name, value]) => ({ name: name.trim(), value: value.trim(), line: at(m.index) })));
    // The rest is read like a script: `:style="{ color: '#f00' }"`, `style={{ ... }}`, and the code of the component.
    const rest = text.replace(/<!--[\s\S]*?-->|<style\b[\s\S]*?<\/style>/gi, spaces);
    const bound = [...rest.matchAll(/(?:\[style\.([a-zA-Z-]+)(?:\.(\w+))?\]|\sstyle:([a-z-]+))\s*=\s*"\s*'?([^"'{}]+)'?\s*"/g)].map((m) => ({ name: kebab(m[1] ?? m[3]), value: `${m[4].trim()}${m[2] && /^-?[\d.]+$/.test(m[4].trim()) ? m[2] : ''}`, line: at(m.index + 1) }));
    return [...blocks, ...inline, ...bound, ...objectsIn(rest, at)];
  }
  const clean = blank(text, { line: true });
  const at = lineCounter(clean);
  const styled = [...clean.matchAll(/\b(?:styled(?:\.\w+|\([^)]*\))(?:\.\w+\([^)]*\))*|css|keyframes|createGlobalStyle)(?:<[^>`]*>)?\s*`((?:\\.|[^`\\])*)`/g)].flatMap((m) => {
    const from = m.index + m[0].length - m[1].length - 1;
    // `${...}` is a value computed in the script: a theme lookup is a token, anything else is left as it is.
    const css = m[1].replace(/\$\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, (all, code) => (/theme|token|vars?\b/i.test(code) ? `var(--t)${spaces(all.slice(8))}`.slice(0, Math.max(8, all.length)) : spaces(all)));
    return extractDeclarations(`x{${css}}`, { lines: true }).map((d) => ({ ...d, line: d.line + at(from) - 1 }));
  });
  return [...styled, ...objectsIn(clean, at)];
}

export function measure(root, { exclude = [] } = {}) {
  const drop = exclude.map(pathMatcher);
  const { files, closed } = listFiles(root);
  let tailwind = false;
  const kinds = new Map();
  const steps = [];
  const r = { rates: Object.fromEntries(CATEGORIES.map(([c]) => [c, { token: 0, literal: 0, places: [] }])), files: 0, unread: closed.map((c) => `${c}: could not be opened`), classes: 0 };
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (leftOut(file, { drop }) || /\.min\.css$|\.(d|test|spec|stories)\.\w+$/.test(file)) continue;
    const manifest = path.basename(file) === 'package.json';
    if (!manifest && ![STYLE, MARKUP, SCRIPT].some((s) => s.has(ext))) { const { unread } = withNoReader(file, DATA); if (unread) kinds.set(unread, [...(kinds.get(unread) ?? []), file]); continue; }
    let found; let text;
    try { text = readFileSync(path.join(root, file), 'utf8'); found = manifest ? [] : declarationsOf(file, text); } catch (e) { if (e.code !== 'ENOENT') r.unread.push(`${file}: ${e.code ?? e.message}`); continue; }
    tailwind ||= usesTailwind(file, text);
    if (MARKUP.has(ext) || CLASSED.has(ext)) {
      const at = lineCounter(text);
      for (const c of arbitraryClasses(text).filter((x) => x.category)) {
        const kind = /(^|[(:])\s*--[\w-]+|\btheme\(/.test(c.value) ? 'token' : LITERAL[c.category](c.value) ? 'literal' : null;
        if (kind) { r.rates[c.category][kind] += 1; r.classes += 1; }
        if (kind === 'literal') r.rates[c.category].places.push(`${file}:${at(c.at)}  ${c.text}`);
      }
      steps.push(...scaleClasses(text));
    }
    const styles = found.filter((d) => !/^(--|[$@])/.test(d.name));
    if (styles.length || STYLE.has(ext)) r.files += 1;
    for (const d of styles) {
      const category = categoryOf(d.name, d.value);
      const kind = category && judgeValue(category, d.value);
      if (!kind) continue;
      r.rates[category][kind] += 1;
      if (kind === 'literal') r.rates[category].places.push(`${file}:${d.line}  ${d.name}: ${d.value.slice(0, 60)}`);
    }
  }
  if (kinds.size) r.unread.push(`${kindsLine(kinds)}. No reader for these: leave them out on purpose with --exclude`);
  if (tailwind) for (const c of steps) { r.rates[c.category].token += 1; r.classes += 1; }
  return r;
}

export const rateOf = ({ token, literal }) => (token + literal ? Math.floor((token / (token + literal)) * 1000) / 10 : null);

function limits(text) {
  if (!text) return {};
  return Object.fromEntries(text.split(',').map((part) => {
    const [name, value] = part.split('=');
    if (!CATEGORIES.some(([c]) => c === name.trim()) || !(Number(value) >= 0 && Number(value) <= 100)) throw new Error(`--min: "${part}" is not a category and a percentage; the categories are ${CATEGORIES.map(([c]) => c).join(', ')}`);
    return [name.trim(), Number(value)];
  }));
}

export function main(args) {
  try {
    const o = parseOptions(args, { values: { min: '', list: '' }, lists: ['exclude'] });
    const root = o.rest[0] ?? '.';
    const problem = rootProblem(root);
    if (problem) throw new Error(problem);
    const min = limits(o.min);
    if (o.list && !CATEGORIES.some(([c]) => c === o.list)) throw new Error(`--list: "${o.list}" is not a category`);
    const r = measure(root, o);
    const under = [];
    for (const [category] of CATEGORIES) {
      const row = r.rates[category];
      const rate = rateOf(row);
      console.log(`${category.padEnd(8)}  ${rate === null ? 'nothing to measure' : `${rate}%  (${row.token} with a token, ${row.literal} written in place)`}`);
      if (min[category] !== undefined && rate !== null && rate < min[category]) under.push(`${category} is at ${rate}%, under ${min[category]}%`);
      if (o.list === category) row.places.forEach((p) => console.log(`  ${p}`));
    }
    console.log(`read ${r.files} file(s) with styles${r.classes ? ` and ${r.classes} class(es) of Tailwind` : ''}`);
    under.forEach((u) => console.error(`FINDING  ${u}`));
    r.unread.forEach((u) => console.error(`NOT READ  ${u}`));
    const measured = Object.values(r.rates).some((row) => rateOf(row) !== null);
    if (!measured) console.error('NOT MEASURED  no style with a colour, a length, a shadow or a time was found');
    if (under.length) return 1;
    return measured && !r.unread.length ? 0 : 2;
  } catch (e) {
    console.error(`could not measure: ${e.message}`);
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
