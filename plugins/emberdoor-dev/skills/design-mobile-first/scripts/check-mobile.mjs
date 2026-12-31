#!/usr/bin/env node
// Emberdoor: checks a project for a small screen first. The source is read always; the page is measured when there is
// a built one and a browser. Apache-2.0. Node >= 22, standard library only. No install.
//
// Usage:
//   node check-mobile.mjs [folder] [--page <URL | built.html>] [--root <build folder>] [--widths 320,390]
//        [--exclude <path>]... [--allow 'selector=reason']... [--large-first 'reason'] [--browser <path>] [--out <folder>]
//
// Source: base rules that a query for small screens undoes, 100vh, fixed bars with no safe area, and form fields with
// the wrong keyboard or no autofill, in HTML, JSX, Vue, Svelte, Astro and Angular. Each has path:line.
// Page: target size (WCAG 2.2 SC 2.5.8) and reflow at 320 px (SC 1.4.10), by check-page.mjs.
// --large-first: the project has decided to start from the large screen. Its undone base rules become advice.
//
// Exit codes: 0 clean, 1 findings, 2 nothing found wrong but a part was not measured (no page given, no browser, an
// unread file). 2 is not a pass.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { extractDeclarations, isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { blank, lineCounter } from '../../design-palette/scripts/extract-colours.mjs';
import { leftOut, listFiles, pathMatcher, rootProblem } from '../../find-existing-code/scripts/sources.mjs';
import { main as checkPage } from '../../check-rendered-page/scripts/check-page.mjs';
import { countQueries, edgeBars, fullHeights, undoneBases } from './small-first.mjs';
import { checkFields } from './fields.mjs';
import { flat } from '../../../lib/printable.mjs';

const STYLE = new Set(['.css', '.scss', '.less', '.pcss']);
const MARKUP = new Set(['.html', '.htm', '.vue', '.svelte', '.astro', '.jsx', '.tsx']);
const SCREEN_CLASS = /(?<![\w-])((?:[a-z]+:)*(?:min-)?h-screen)(?![\w-])/g;
const spaces = (m) => m.replace(/[^\n]/g, ' ');

/** The text of a file with everything but its styles made blank, so that each line keeps its number. */
function onlyStyles(text) {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(/(<style\b[^>]*>)([\s\S]*?)<\/style>/gi)) {
    const from = m.index + m[1].length;
    out += spaces(text.slice(last, from)) + m[2];
    last = from + m[2].length;
  }
  return out + spaces(text.slice(last));
}

function checkStyles(css, isScss) {
  const text = blank(css, { line: isScss });
  const declarations = extractDeclarations(text, { lines: true, nest: true });
  return { queries: countQueries(declarations), findings: [...undoneBases(declarations), ...fullHeights(declarations), ...edgeBars(declarations)] };
}

/** One file: its findings with a line, what it could not tell, and the width queries it holds. */
export function checkFile(file, text) {
  const ext = path.extname(file).toLowerCase();
  if (STYLE.has(ext)) return { ...checkStyles(text, ext !== '.css'), unsure: [], fields: 0 };
  const at = lineCounter(text);
  const clean = text.replace(/<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}/g, spaces);
  const style = /<style\b/i.test(clean) ? checkStyles(onlyStyles(clean), true) : { queries: null, findings: [] };
  const fields = checkFields(clean, at);
  const screens = [...clean.matchAll(SCREEN_CLASS)].filter((m) => !/h-(dvh|svh)/.test(clean.slice(Math.max(0, m.index - 120), m.index + 120))).map((m) => ({ line: at(m.index), rule: 'full-height', text: `the class ${m[1]} is 100vh in Tailwind CSS: use h-dvh or h-svh` }));
  return { queries: style.queries, findings: [...style.findings, ...fields.findings, ...screens].sort((a, b) => a.line - b.line), unsure: fields.unsure, fields: fields.fields };
}

const isRead = (file, text) => STYLE.has(path.extname(file).toLowerCase()) || MARKUP.has(path.extname(file).toLowerCase()) || (/\.ts$/.test(file) && /\btemplate\s*:\s*`/.test(text));

export function checkSource(root, { exclude = [] } = {}) {
  const drop = exclude.map(pathMatcher);
  const { files, closed } = listFiles(root);
  const r = { findings: [], unsure: [], unread: closed.map((c) => `${c}: could not be opened`), files: 0, fields: 0, topBars: [], queries: { min: 0, max: 0, both: 0, container: 0 } };
  let cover = false;
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (leftOut(file, { drop }) || /\.(d|test|spec|stories)\.\w+$|\.min\.css$/.test(file)) continue;
    if (['.sass', '.styl'].includes(ext)) { r.unread.push(`${file}: indented syntax is not read`); continue; }
    if (!STYLE.has(ext) && !MARKUP.has(ext) && ext !== '.ts') continue;
    let text;
    try { text = readFileSync(path.join(root, file), 'utf8'); } catch (e) { r.unread.push(`${file}: ${e.code ?? e.message}`); continue; }
    cover ||= /viewport-fit\s*=\s*cover/i.test(text);
    if (!isRead(file, text)) continue;
    r.files += 1;
    const one = checkFile(file, text);
    r.fields += one.fields;
    for (const k of Object.keys(r.queries)) r.queries[k] += one.queries?.[k] ?? 0;
    r.findings.push(...one.findings.map((f) => ({ ...f, file })));
    r.unsure.push(...one.unsure.map((u) => `${file}:${u.line}  ${u.text}`));
  }
  // Without viewport-fit=cover the browser keeps the page clear of a notch by itself, so a bar at the top needs nothing.
  const top = cover ? [] : r.findings.filter((f) => f.side === 'top');
  return { ...r, findings: r.findings.filter((f) => !top.includes(f)), topBars: top };
}

function parseArgs(args) {
  const o = { folder: null, exclude: [], allow: [], widths: '320,390' };
  for (let i = 0; i < args.length; i += 1) {
    if (!args[i].startsWith('--')) { if (o.folder) throw new Error('one folder at a time'); o.folder = args[i]; continue; }
    const name = args[i].slice(2);
    if (!['page', 'root', 'widths', 'exclude', 'allow', 'large-first', 'browser', 'out'].includes(name)) throw new Error(`unknown option ${args[i]}`);
    const value = args[i += 1];
    if (!value?.trim()) throw new Error(`--${name} needs a value`);
    if (Array.isArray(o[name])) o[name].push(value); else o[name] = value;
  }
  o.folder ??= '.';
  const problem = rootProblem(o.folder);
  if (problem) throw new Error(problem);
  return o;
}

const pageArgs = (o) => [o.page, '--targets', '--widths', o.widths, ...(o.root ? ['--root', o.root] : []), ...(o.out ? ['--out', o.out] : []), ...(o.browser ? ['--browser', o.browser] : []), ...o.allow.flatMap((a) => ['--allow', a])];

export async function main(args, { log: say = console.log, error: warn = console.error } = {}) {
  const log = (line) => say(flat(line));
  const error = (line) => warn(flat(line));
  try {
    const o = parseArgs(args);
    const s = checkSource(o.folder, o);
    const advice = (f) => f.rule === 'base-undone' && o['large-first'];
    for (const f of s.findings) log(`${advice(f) ? 'ADVICE ' : 'FINDING'}  ${f.rule}  ${f.file}:${f.line}  ${f.text}`);
    s.unsure.forEach((u) => log(`CANNOT TELL  ${u}`));
    s.unread.forEach((u) => error(`NOT READ  ${u}`));
    const { min, max, both, container } = s.queries;
    log(`source: ${s.files} file(s), ${s.fields} text field(s). Width queries: ${min} from the small side, ${max} from the large side, ${both} between two widths, ${container} on a container.`);
    if (s.topBars.length) log(`${s.topBars.length} bar(s) at the top edge with no safe area: not a finding, because no file here asks for the whole screen with viewport-fit=cover. Look at the page that loads them if it is elsewhere`);
    s.topBars.forEach((f) => log(`note  ${f.file}:${f.line}  ${f.text}`));
    if (o['large-first']) log(`This project starts from the large screen: ${o['large-first']}`);
    if (!s.files) error('NOT MEASURED  no stylesheet or template was found');
    let page = 2;
    if (o.page) page = await checkPage(pageArgs(o), { log: (l) => log(`page  ${l}`), error: (l) => error(`NOT MEASURED  target size and reflow: ${l}`) });
    else error('NOT MEASURED  target size and reflow: give the built page with --page');
    if (s.findings.some((f) => !advice(f)) || page === 1) return 1;
    return page === 0 && s.files && !s.unread.length && !s.unsure.length ? 0 : 2;
  } catch (e) {
    error(`could not measure: ${String(e.message).slice(0, 400)}`);
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
