#!/usr/bin/env node
// Foundry: a quick look at the source for three accessibility defects, in any template syntax.
// Apache-2.0. Node >= 22, standard library only. No install, no network.
//
// Usage: node static-scan.mjs <folder or file> [more ...]
//
// Reads HTML, JSX, TSX, Vue, Svelte, Astro, Angular templates (also inline), CSS, SCSS and Less. It finds
//   1. a click handler on an element that is not a control (WCAG 2.2 SC 2.1.1);
//   2. a positive tabindex (SC 2.4.3);
//   3. an outline removed with no other focus style in the same rule (SC 2.4.7).
// Each line is a candidate for a person to judge: another rule or a wrapper may already solve it.
//
// Exit codes: 0 nothing found, 1 candidates found, 2 there was no file it can read.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import process from 'node:process';
import { extractDeclarations, isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';

const MARKUP = new Set(['.html', '.htm', '.jsx', '.tsx', '.js', '.ts', '.vue', '.svelte', '.astro']);
const STYLES = new Set(['.css', '.scss', '.less']);
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'vendor', 'out']);
const CONTROLS = new Set(['a', 'button', 'input', 'select', 'textarea', 'summary', 'option', 'label', 'area', 'details', 'dialog', 'video', 'audio']);
const CLICK = /^(\(click\)|(@|v-on:|on:)click([.|].*)?|onclick)$/i;
const KEY = /^(\((keydown|keyup|keypress)[^)]*\)|(@|v-on:|on:)key(down|up|press)([.|].*)?|onkey(down|up|press))$/i;

/** Files under a path, without what a tool installed or built. */
function filesOf(root) {
  if (statSync(root).isFile()) return [root];
  return readdirSync(root, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return e.name.startsWith('.') || SKIP.has(e.name) ? [] : filesOf(join(root, e.name));
    return e.isFile() ? [join(root, e.name)] : [];
  });
}

/** Attributes of one tag, read with quotes and braces balanced, so that `a > b` in a handler is not its end. */
function readTag(text, from) {
  const attributes = new Map();
  let i = from;
  while (i < text.length) {
    while (/[\s/]/.test(text[i] ?? '')) i += 1;
    if (i >= text.length || text[i] === '>') break;
    const start = i;
    if (text[i] === '{') { i = closing(text, i); continue; } // {...props}
    while (i < text.length && !/[\s=>]/.test(text[i]) && !text.startsWith('/>', i)) i += 1;
    const name = text.slice(start, i);
    let value = '';
    if (text[i] === '=') {
      const v = i + 1;
      if (text[v] === '"' || text[v] === "'") { const end = text.indexOf(text[v], v + 1); i = end === -1 ? text.length : end + 1; }
      else if (text[v] === '{') i = closing(text, v);
      else { i = v; while (i < text.length && !/[\s>]/.test(text[i])) i += 1; }
      value = text.slice(v, i).replace(/^["'{]|["'}]$/g, '').trim();
    }
    if (i === start) i += 1;
    attributes.set(name, value);
  }
  return attributes;
}

function closing(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    if (text[i] === '}' && (depth -= 1) === 0) return i + 1;
  }
  return text.length;
}

const lineAt = (text, index) => text.slice(0, index).split('\n').length;
const blank = (m) => m.replace(/[^\n]/g, ' '); // keeps the line numbers

function scanMarkup(file, raw) {
  const text = raw.replace(/<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}/g, blank);
  const found = [];
  for (const m of text.matchAll(/<([a-z][a-z0-9]*)(?=[\s/>])/g)) { // a capital or a dash is a component: its own file is read
    const attributes = readTag(text, m.index + m[0].length);
    const names = [...attributes.keys()];
    const get = (name) => [...attributes].find(([k]) => k.toLowerCase().replace(/^(:|v-bind:|\[)|\]$/g, '').replace(/^attr\./, '') === name)?.[1];
    const at = `${file}:${lineAt(text, m.index)}`;
    const complete = get('role') && get('tabindex') !== undefined && names.some((k) => KEY.test(k));
    if (names.some((k) => CLICK.test(k)) && !CONTROLS.has(m[1]) && !complete) found.push(`${at}  <${m[1]}> has a click handler and is not a control  [SC 2.1.1 Keyboard (A)]`);
    if (/^[1-9]\d*$/.test(get('tabindex') ?? '')) found.push(`${at}  tabindex="${get('tabindex')}" changes the focus order  [SC 2.4.3 Focus Order (A)]`);
  }
  return found;
}

function scanStyles(file, text) {
  const all = extractDeclarations(text, { lineComments: extname(file) !== '.css' });
  const removed = all.filter((d) => /^outline(-style|-width)?$/.test(d.name) && /^(none|0(px)?)$/.test(d.value.trim()));
  // Another style replaces the outline only in a focus rule: a border that is always there shows no focus.
  return removed.filter((d) => !/:not\(:focus-visible\)/.test(d.selector))
    .filter((d) => !/:focus(-visible|-within)?\b/.test(d.selector) || !all.some((o) => o.selector === d.selector && /^(box-shadow|border(-color|-width)?|background(-color)?|text-decoration)$/.test(o.name) && o.value !== 'none'))
    .map((d) => `${file}  "${d.selector}" removes the outline and sets nothing else  [SC 2.4.7 Focus Visible (AA)]`);
}

function main(roots) {
  let files;
  try {
    if (roots.length === 0) throw new Error('usage: static-scan.mjs <folder or file> [more ...]');
    files = [...new Set(roots.flatMap(filesOf))];
  } catch (e) {
    console.error(`could not measure: ${e.message}`);
    return 2;
  }
  const markup = files.filter((f) => MARKUP.has(extname(f)) && !/\.(d|test|spec)\.[jt]sx?$/.test(f));
  const styles = files.filter((f) => STYLES.has(extname(f)));
  if (markup.length + styles.length === 0) {
    console.error('could not measure: no HTML, JSX, TSX, Vue, Svelte, Astro, Angular or CSS file was found');
    return 2;
  }
  const found = [...markup.flatMap((f) => scanMarkup(f, readFileSync(f, 'utf8'))), ...styles.flatMap((f) => scanStyles(f, readFileSync(f, 'utf8')))];
  found.forEach((f) => console.log(f));
  console.log(`read ${markup.length} template or script files and ${styles.length} stylesheets: ${found.length} candidates to judge`);
  return found.length ? 1 : 0;
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
