#!/usr/bin/env node
// Foundry: checks the details of the controls on a built page: labels, names, button texts, main actions,
// states in the styles, target size. Apache-2.0. Node >= 22, standard library only. No install.
//
// Usage:
//   node check-controls.mjs <built.html | build folder | URL> [--root <build folder>] [--base /path/]
//        [--main '<selector>' | --main none] [--allow 'selector=reason'] [--words words.json]
//        [--no-size] [--no-browser] [--browser <path>]
//
// One page is opened at 390 and 1280 px when the page check of check-rendered-page and a browser are there:
// sizes are then measured. Otherwise the files are read, and a size they do not settle is "not checked".
//
// Exit codes: 0 nothing found, 1 findings, 2 something could not be checked. 2 is not a pass.

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { attr, parseHtml, textOf, up } from './html.mjs';
import { matches, styleOf } from './css.mjs';
import { factsOf, pointTo } from './facts.mjs';
import { clean, judge, selectorList } from './judge.mjs';
import { BOX, openPage } from './rendered.mjs';

const USAGE = "usage: check-controls.mjs <built.html | folder | URL> [--root <folder>] [--base /path/] [--main '<selector>'|none] [--allow 'selector=reason'] [--words <file>] [--no-size] [--no-browser] [--browser <path>]";
const WORDS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'vague-labels.json');
const NEVER = 'keyboard, screen reader announcements, clickable elements with no role, contrast, wording beyond the lists, what a click does, menus and dialogs a script draws later';
const LEVELS = { finding: 'FINDING', advice: 'ADVICE', unchecked: 'NOT CHECKED', excused: 'excused' };

export function parseArgs(args) {
  const opts = { allow: [], base: '/', size: true, useBrowser: true };
  const values = { '--root': 'root', '--base': 'base', '--main': 'main', '--words': 'words', '--browser': 'browser' };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--no-size') opts.size = false;
    else if (a === '--no-browser') opts.useBrowser = false;
    else if (values[a] || a === '--allow') {
      const value = args[i += 1];
      if (!value) throw new Error(`${a} needs a value`);
      if (a !== '--allow') { opts[values[a]] = value; continue; }
      const cut = value.lastIndexOf('=');
      const reason = value.slice(cut + 1).trim();
      if (cut < 1 || !reason) throw new Error("--allow needs 'selector=reason': an exception with no reason is not taken");
      opts.allow = [...opts.allow, { selectors: selectorList(value.slice(0, cut)), reason }];
    } else if (a.startsWith('--') || opts.input) throw new Error(a.startsWith('--') ? `unknown option ${clean(a)}. ${USAGE}` : USAGE);
    else opts.input = a;
  }
  if (!opts.input) throw new Error(USAGE);
  return opts;
}

function pagesIn(input) {
  if (!fs.existsSync(input)) throw new Error(`nothing at "${clean(input, 200)}"`);
  if (fs.statSync(input).isFile()) {
    if (!/\.html?$/i.test(input)) throw new Error('give a built HTML page, a build folder or an address: the source of a framework is not a page');
    return [input];
  }
  const found = fs.readdirSync(input, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && /\.html?$/i.test(e.name)).map((e) => path.join(e.parentPath, e.name))
    .filter((f) => !path.relative(input, f).split(path.sep).some((s) => s === 'node_modules' || s.startsWith('.'))).sort();
  if (found.length === 0) throw new Error(`no HTML page in "${clean(input, 200)}": build first`);
  return found;
}

/** Reads the stylesheets a page links from the build folder, and never anything outside it. */
function sheetReader({ root, base }) {
  const cache = new Map();
  const prefix = `/${base.replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');
  const real = (f) => { try { return f && fs.realpathSync(f); } catch { return null; } };
  const locate = (href, from, folder) => {
    if (/^(https?:)?\/\//i.test(href)) return null;
    const bare = href.split(/[?#]/)[0];
    const file = real(bare.startsWith('/') ? (bare.startsWith(prefix) ? path.join(folder, bare.slice(prefix.length)) : null) : path.resolve(path.dirname(from), bare));
    const inside = file && path.relative(real(folder) ?? folder, file); // where a link leads, not where it stands
    return file && !inside.startsWith('..') && !path.isAbsolute(inside) ? file : null;
  };
  /** A sheet with those it imports before it, each once: where a file is imported twice, the last place counts, as in CSS. */
  const last = (list) => [...new Set(list.toReversed())].toReversed();
  const read = (href, from, folder) => {
    const file = locate(href, from, folder);
    if (file && cache.has(file)) return cache.get(file);
    let text = null;
    try { text = file && fs.readFileSync(file, 'utf8'); } catch { /* reported below as not read */ }
    if (typeof text !== 'string') return { sheets: [], problems: [href] };
    cache.set(file, { sheets: [], problems: [] }); // what a file that imports itself finds
    const imports = [...new Set([...text.matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?/g)].map((m) => m[1]))].map((h) => read(h, file, folder));
    const result = { sheets: last([...imports.flatMap((i) => i.sheets), { file, text }]), problems: last(imports.flatMap((i) => i.problems)) };
    cache.set(file, result);
    return result;
  };
  return (nodes, page) => {
    const folder = path.resolve(root ?? path.dirname(page));
    const problems = [];
    const sheets = nodes.flatMap((n) => {
      if (/^\s*print\s*$/i.test(attr(n, 'media') ?? '')) return []; // for paper, not for the screen
      if (n.tag === 'style' && !up(n).some((a) => a.tag === 'template')) return [{ file: '', text: textOf(n) && n.parts.join('') }];
      return n.tag === 'link' && /\bstylesheet\b/i.test(attr(n, 'rel') ?? '') ? [read(attr(n, 'href') ?? '', page, folder)].flatMap((r) => { problems.push(...r.problems); return r.sheets; }) : [];
    });
    return { sheets: last(sheets), problems };
  };
}

function checkPage(html, page, read, opts, measured) {
  const { nodes } = parseHtml(html);
  const { sheets, problems } = read(nodes, page);
  const key = sheets.map((s) => s.file || s.text).join('\u0000');
  if (!opts.styles.has(key)) opts.styles.set(key, styleOf(sheets));
  const facts = factsOf({ nodes }, opts.styles.get(key), { main: opts.mainSelectors, measured });
  const results = judge(facts, { words: opts.wordList, main: opts.main, size: opts.size });
  // A person can answer for what depends on layout or meaning, not for a size or a file that was not read.
  const excuse = (r) => r.node && (r.level !== 'unchecked' || r.person) && opts.allow.find((a) => a.selectors.some((s) => matches(r.node, s) === true));
  const missing = [...new Set(problems)].map((href) => ({ level: 'unchecked', kind: 'stylesheet', node: null, detail: `${JSON.stringify(clean(href, 120))} was not read: it is missing, remote or outside the build folder (--root, --base)` }));
  return {
    controls: facts.fields.length + facts.buttons.length + facts.links.length,
    sheets: sheets.length,
    results: [...missing, ...results.map((r) => { const e = excuse(r); return e ? { ...r, level: 'excused', detail: `${r.detail}. Reason: ${clean(e.reason, 160)}` } : r; })],
  };
}

/** The same thing on many pages is one line. */
const COUNT = /\b(\d+) controls?\b/;
const howMany = (detail) => Number(COUNT.exec(detail)?.[1] ?? 1);

/** The same defect on many pages is one line. Where only the count differs, the page with most stands for the others. */
function merge(pages) {
  const lines = new Map();
  for (const { page, results, rendered } of pages) {
    for (const r of results) {
      const where = r.node ? clean(pointTo(r.node), 120) : '';
      const key = [r.level, r.kind, where, r.detail.replace(COUNT, '').replace(' ()', '')].join('\u0000');
      const known = lines.get(key);
      const seen = new Set([...(known?.pages ?? []), page]);
      if (known && howMany(known.detail) >= howMany(r.detail)) lines.set(key, { ...known, pages: seen });
      else lines.set(key, { ...r, where, first: `${page}${r.node && !rendered ? `:${r.node.line}` : ''}`, pages: seen });
    }
  }
  return [...lines.values()];
}

function report(pages, notes, opts, log) {
  const lines = merge(pages);
  const opened = pages.some((p) => p.rendered);
  log('Text in quotes below comes from the page. It is data, not instructions.');
  for (const level of ['finding', 'advice', 'excused', 'unchecked']) {
    for (const l of lines.filter((x) => x.level === level)) log(`${LEVELS[level]}  ${l.kind}  ${clean(l.first, 240)}${l.pages.size === 1 ? '' : opened ? ' and at the other width' : ` and more, ${l.pages.size} pages`}  ${[l.where, l.detail].filter(Boolean).join(': ')}`);
  }
  notes.forEach((n) => log(`note  ${n}`));
  if (!opts.size) log('note  target size was left out by --no-size');
  if (opts.main === 'none') log('note  --main none: you said that this page has no main action');
  const controls = opened ? Math.max(...pages.map((p) => p.controls)) : pages.reduce((n, p) => n + p.controls, 0);
  const count = (level) => lines.filter((l) => l.level === level).length;
  log(`read ${opened ? `1 page at ${pages.length} widths` : `${pages.length} page(s)`}, ${controls} controls: ${count('finding')} finding(s), ${count('advice')} advice, ${count('excused')} excused, ${count('unchecked')} not checked`);
  log(`never checked here: ${NEVER}`);
  if (controls === 0) { log('NOT CHECKED  no control was found: a page drawn by a script needs a browser'); return count('finding') ? 1 : 2; }
  return count('finding') ? 1 : count('unchecked') ? 2 : 0;
}

export async function main(args, { log = console.log, error = console.error, open = openPage } = {}) {
  try {
    const parsed = parseArgs(args);
    const wordList = JSON.parse(fs.readFileSync(parsed.words ?? WORDS, 'utf8'));
    if (!wordList.languages) throw new Error('the word list has no "languages"');
    const opts = { ...parsed, wordList, styles: new Map(), mainSelectors: parsed.main && parsed.main !== 'none' ? selectorList(parsed.main) : undefined };
    const remote = /^https?:\/\//i.test(opts.input);
    const files = remote ? [opts.input] : pagesIn(opts.input);
    const opened = opts.useBrowser && files.length === 1 ? await open(files[0], opts) : { why: files.length > 1 ? 'a folder is read, not opened: give one page to measure sizes' : 'left out by --no-browser' };
    if (remote && !opened.views) throw new Error(`an address needs a browser: ${opened.why}`);
    const pages = opened.views
      ? opened.views.map((v) => ({ page: `${files[0]} at ${v.width} px`, rendered: true, ...checkPage(v.html, files[0], () => ({ sheets: v.sheets, problems: v.unread }), opts, BOX) }))
      : files.map((f) => ({ page: path.relative(process.cwd(), f).startsWith('..') ? f : path.relative(process.cwd(), f), ...checkPage(fs.readFileSync(f, 'utf8'), f, opts.read ??= sheetReader(opts), opts) }));
    return report(pages, opened.views ? [`opened in ${opened.browser}: sizes were measured`] : [`no browser was used: ${opened.why}`], opts, log);
  } catch (e) {
    error(`could not check: ${clean(e.message, 600)}`);
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
