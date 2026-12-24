// Emberdoor: reads the templates and stylesheets of a site, whatever made them.
// Apache-2.0. Node >= 22, standard library only. Used by the direction and typography checks.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { extractDeclarations } from '../../design-tokens/scripts/check-token-contrast.mjs';

const MARKUP = new Set(['.html', '.htm', '.xhtml', '.jsx', '.tsx', '.vue', '.svelte', '.astro', '.mdx', '.php', '.twig', '.erb', '.ejs', '.hbs', '.liquid', '.njk', '.j2', '.jinja', '.cshtml', '.razor', '.jsp', '.ftl', '.heex', '.templ']);
const STYLES = new Set(['.css', '.scss', '.less']);
const BUILT = new Set(['dist', 'build', 'vendor', 'out']); // often a copy of the sources, sometimes the files visitors get
const TOOLS = new Set(['node_modules', 'coverage', '__pycache__']);
const skips = (name) => name.startsWith('.') || BUILT.has(name) || TOOLS.has(name);
const MAX_BYTES = 4 * 1024 * 1024;
const READ_WHOLE = new Set(['script', 'style']);

/** Files under a path, in name order, without what a tool installed or built. The path itself is always read. */
export function filesOf(root) {
  if (statSync(root).isFile()) return [root];
  return readdirSync(root, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => {
    if (e.isDirectory()) return skips(e.name) ? [] : filesOf(join(root, e.name));
    return e.isFile() ? [join(root, e.name)] : [];
  });
}

/** The folders under a path that `filesOf` leaves out. */
function skippedUnder(root) {
  if (statSync(root).isFile()) return [];
  return readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory())
    .flatMap((e) => (skips(e.name) ? [{ path: join(root, e.name), built: BUILT.has(e.name) }] : skippedUnder(join(root, e.name))));
}

function holds(folder, wanted) {
  try {
    return readdirSync(folder, { withFileTypes: true }).some((e) => (e.isDirectory() ? !TOOLS.has(e.name) && !e.name.startsWith('.') && holds(join(folder, e.name), wanted) : e.isFile() && wanted(e.name)));
  } catch { return true; } // a folder that cannot be opened is not known to be empty
}

/**
 * What was left out: `notes` names every folder, `unmeasured` the build folders that hold files of the wanted kind
 * and that nobody named. A check that read past them cannot be called clean.
 */
export function leftOut(roots, wanted, kind) {
  const named = new Set(roots.map((r) => resolve(r)));
  const folders = roots.flatMap(skippedUnder).filter((f) => !named.has(resolve(f.path)));
  const held = folders.filter((f) => f.built && holds(f.path, wanted));
  return {
    notes: folders.length ? [`folders not read: ${folders.map((f) => f.path).join(', ')}`] : [],
    unmeasured: held.map((f) => `the folder ${f.path} holds ${kind} and was skipped: name it too if visitors get it, or name only the folder of your sources`),
  };
}

export const isMarkup = (file) => MARKUP.has(extname(file).toLowerCase());
export const isStyle = (file) => STYLES.has(extname(file).toLowerCase());

/** Where a tag ends: the first `>` outside quotes and braces. */
function tagEnd(text, from) {
  let quote = null;
  let depth = 0;
  for (let i = from; i < text.length; i += 1) {
    const c = text[i];
    if (quote) { if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || (c === '`' && depth > 0)) quote = c;
    else if (c === '{') depth += 1;
    else if (c === '}') depth = Math.max(0, depth - 1);
    else if (c === '>' && depth === 0) return i;
  }
  return text.length;
}

/**
 * The parts of a template in order: opening tags, closing tags and the text between them. Comments are
 * dropped; the content of a script or style element comes as one `raw` part. One pass, whatever the input.
 * @returns {{ kind:'open'|'close'|'text'|'raw', name?:string, attributes?:string, text?:string, at:number }[]}
 */
export function partsOf(text) {
  const out = [];
  const lower = text.toLowerCase();
  let i = 0;
  let from = 0;
  const flush = (to) => { if (to > from) out.push({ kind: 'text', text: text.slice(from, to), at: from }); };
  while (i < text.length) {
    const open = text.indexOf('<', i);
    if (open === -1) break;
    if (text.startsWith('<!--', open)) {
      flush(open);
      const end = text.indexOf('-->', open + 4);
      i = end === -1 ? text.length : end + 3;
      from = i;
      continue;
    }
    const name = /^<(\/?)([A-Za-z][\w.:-]{0,80}|!)/.exec(text.slice(open, open + 84));
    if (!name) { i = open + 1; continue; }
    flush(open);
    const end = tagEnd(text, open + name[0].length);
    const tag = name[2].toLowerCase();
    i = Math.min(text.length, end + 1);
    if (name[1]) out.push({ kind: 'close', name: tag, at: open });
    else if (tag !== '!') {
      const attributes = text.slice(open + name[0].length, end);
      out.push({ kind: 'open', name: tag, attributes, at: open });
      if (READ_WHOLE.has(tag) && !attributes.endsWith('/')) {
        const close = lower.indexOf(`</${tag}`, i);
        const stop = close === -1 ? text.length : close;
        out.push({ kind: 'raw', name: tag, text: text.slice(i, stop), at: i });
        i = stop;
      }
    }
    from = i;
  }
  flush(text.length);
  return out;
}

/** The value of one attribute written with quotes, also inside braces; '' when it is not there. */
export function attribute(attributes, name) {
  const m = new RegExp(`(?:^|[\\s"'])${name}\\s{0,4}=\\s{0,4}\\{?\\s{0,4}(?:"([^"]{0,4000})"|'([^']{0,4000})'|\`([^\`]{0,4000})\`)`, 'i').exec(attributes);
  return m ? m[1] ?? m[2] ?? m[3] : '';
}

/** Declarations of a template: its style elements and its style attributes. */
function inlineStyles(parts) {
  return parts.flatMap((p) => {
    if (p.kind === 'raw' && p.name === 'style') return extractDeclarations(p.text, { lineComments: false });
    if (p.kind !== 'open') return [];
    const style = attribute(p.attributes, 'style');
    return style ? extractDeclarations(`${p.name}[style]{${style}}`) : [];
  });
}

/**
 * Everything the checks read.
 * @returns {{ declarations:object[], pages:{file:string,parts:object[]}[], stylesheets:{file:string,text:string}[], notes:string[], unmeasured:string[] }}
 * `unmeasured` is everything that should have been read and was not: a check that has any never exits 0.
 */
export function readSources(roots) {
  const files = [...new Set(roots.flatMap(filesOf))].filter((f) => isMarkup(f) || isStyle(f));
  const out = { declarations: [], pages: [], stylesheets: [], ...leftOut(roots, isStyle, 'stylesheets') };
  for (const file of files) {
    let text;
    try {
      if (statSync(file).size > MAX_BYTES) throw new Error(`larger than ${MAX_BYTES / 1024 / 1024} MB`);
      text = readFileSync(file, 'utf8');
    } catch (e) { out.unmeasured.push(`could not read ${file} (${e.code ?? e.message})`); continue; }
    if (isStyle(file)) {
      out.stylesheets.push({ file, text });
      out.declarations.push(...extractDeclarations(text, { lineComments: extname(file).toLowerCase() !== '.css' }).map((d) => ({ ...d, file })));
    } else {
      const parts = partsOf(text);
      out.pages.push({ file, parts });
      out.declarations.push(...inlineStyles(parts).map((d) => ({ ...d, file })));
    }
  }
  return out;
}

/** Splits on commas that are not inside parentheses or brackets. */
export function splitList(value) {
  const out = [''];
  let depth = 0;
  for (const c of value) {
    if (c === '(' || c === '[') depth += 1;
    if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
    if (c === ',' && depth === 0) out.push(''); else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

/** Removes what stands between two marks, in one pass. An opening with no closing is left as it is. */
export function without(text, open, close) {
  let out = '';
  let i = 0;
  for (;;) {
    const a = text.indexOf(open, i);
    const b = a === -1 ? -1 : text.indexOf(close, a + open.length);
    if (b === -1) return out + text.slice(i);
    out += text.slice(i, a);
    i = b + close.length;
  }
}
