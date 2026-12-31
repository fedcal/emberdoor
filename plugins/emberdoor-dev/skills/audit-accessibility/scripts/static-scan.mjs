#!/usr/bin/env node
// Emberdoor: a quick look at the source for three accessibility defects, in any template syntax.
// Apache-2.0. Node >= 22, standard library only. No install, no network.
//
// Usage: node static-scan.mjs <folder or file> [more ...]
//
// Reads HTML, JSX, TSX, Vue, Svelte, Astro, Angular templates (also inline), CSS, SCSS and Less. It finds
//   1. a click handler on something that is not a control (WCAG 2.2 SC 2.1.1): an element, a link with no
//      href, a component host, an Angular host listener, or a role pattern that cannot take focus or misses Enter;
//   2. a positive tabindex (SC 2.4.3);
//   3. an outline removed with nothing visible in its place in the same focus rule (SC 2.4.7).
// Each line is a candidate for a person to judge: another rule or a wrapper may already solve it.
// A component whose name says it is a control (IconButton, app-link) is assumed to render one, and the
// summary line counts them. Handlers added by script (addEventListener) are not seen.
//
// Exit codes: 0 nothing found, 1 candidates found, 2 there was no file it can read, or a file could not be read.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import process from 'node:process';
import { visibleLine } from '../../../lib/printable.mjs';
import { isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { scanStyles } from './focus-style.mjs';

const MARKUP = new Set(['.html', '.htm', '.jsx', '.tsx', '.js', '.ts', '.vue', '.svelte', '.astro']);
const STYLES = new Set(['.css', '.scss', '.less']);
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'vendor', 'out']);
// A link or an area is a control only with a destination; the rest are controls by themselves.
const CONTROLS = new Set(['button', 'input', 'select', 'textarea', 'summary', 'option', 'label', 'details', 'dialog', 'video', 'audio']);
const DESTINATION = ['href', 'routerlink', 'xlink:href'];
const ROLES = new Set(['button', 'link', 'checkbox', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'radio', 'switch', 'tab', 'treeitem', 'slider', 'spinbutton', 'combobox', 'textbox', 'searchbox', 'gridcell']);
const CONTROL_WORDS = new Set(['button', 'link', 'anchor', 'tab', 'menuitem', 'checkbox', 'radio', 'switch', 'toggle', 'option', 'input', 'select', 'textarea', 'combobox', 'slider', 'textbox']);
const POINTER = 'click|dblclick|doubleclick|mousedown|mouseup|pointerdown|pointerup|touchstart|touchend';
const CLICK = new RegExp(`^(\\((${POINTER})\\)|(@|v-on:|on:)(${POINTER})([.|].*)?|on(${POINTER}))$`, 'i');
const NO_OP = /^\s*$|^(noop|void 0|null|undefined|false)(\(\))?;?\s*$|^\(\s*\)\s*=>\s*(\{\s*\}|undefined|null|void 0)\s*$|^function\s*\(\s*\)\s*\{\s*\}$/i;

/** A component named for a control by a whole word at the end of its name: IconButton, app-menu-item; not app-hotlink. */
export function namedForControl(name) {
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[-_.:\s]+/).filter(Boolean).map((w) => w.toLowerCase());
  return CONTROL_WORDS.has(words.at(-1)) || CONTROL_WORDS.has(words.slice(-2).join(''));
}
const MODIFIERS = new Set(['prevent', 'stop', 'self', 'capture', 'once', 'passive', 'exact', 'trusted', 'nonpassive', 'preventdefault', 'stoppropagation', 'ctrl', 'control', 'alt', 'shift', 'meta']);

/** True when a key handler can answer Enter: no key named, or Enter among the keys named. */
export function answersEnter(attribute) {
  const m = /^(?:\(|@|v-on:|on:|on)key(?:down|up|press)([.|][^)]*)?\)?$/i.exec(attribute);
  if (!m) return false;
  const keys = (m[1] ?? '').split(/[.|]/).filter(Boolean).map((k) => k.toLowerCase()).filter((k) => !MODIFIERS.has(k));
  return keys.length === 0 || keys.includes('enter');
}

/** Files under a path, without what a tool installed or built. A link is followed. */
function filesOf(root) {
  if (statSync(root).isFile()) return [root];
  return readdirSync(root, { withFileTypes: true }).flatMap((e) => {
    const full = join(root, e.name);
    if (e.isSymbolicLink()) { try { return statSync(full).isFile() ? [full] : []; } catch { return [full]; } } // a broken link is reported as unreadable
    if (e.isDirectory()) return e.name.startsWith('.') || SKIP.has(e.name) ? [] : filesOf(full);
    return e.isFile() ? [full] : [];
  });
}

/**
 * Attributes of one tag, read with quotes and braces balanced, so that `a > b` in a handler is not its end.
 * `computed`, a Set, receives the names whose value is an expression in braces, and '...' for a spread.
 */
export function readTag(text, from, computed = new Set()) {
  const attributes = new Map();
  let i = from;
  while (i < text.length) {
    while (/[\s/]/.test(text[i] ?? '')) i += 1;
    if (i >= text.length || text[i] === '>') break;
    const start = i;
    if (text[i] === '{') { computed.add('...'); i = closing(text, i); continue; } // {...props}
    while (i < text.length && !/[\s=>]/.test(text[i]) && !text.startsWith('/>', i)) i += 1;
    const name = text.slice(start, i);
    let value = '';
    if (text[i] === '=') {
      const v = i + 1;
      if (text[v] === '"' || text[v] === "'") { const end = text.indexOf(text[v], v + 1); i = end === -1 ? text.length : end + 1; }
      else if (text[v] === '{') { computed.add(name); i = closing(text, v); }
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
const bound = (name) => /^(:|v-bind:|\[)/.test(name) || /^\{/.test(name);

/** One opening tag: what it is, and whether a keyboard can operate it. */
function judgeTag(rawName, attributes, html) {
  const name = html ? rawName.toLowerCase() : rawName;
  const entries = [...attributes];
  const find = (wanted) => entries.find(([k]) => k.toLowerCase().replace(/^(:|v-bind:|\[)|\]$/g, '').replace(/^attr\./, '') === wanted);
  const value = (wanted) => find(wanted)?.[1];
  const names = entries.map(([k]) => k);
  const clicked = names.some((k) => CLICK.test(k));
  const role = find('role');
  const tabindex = find('tabindex');
  const tabValue = tabindex?.[1]?.trim() ?? '';
  // A literal value is judged as written, bound or not; only an expression is taken on trust.
  const focusable = tabindex && (/^-?\d+$/.test(tabValue) ? Number(tabValue) >= 0 : bound(tabindex[0]));
  const interactiveRole = role && (bound(role[0]) || ROLES.has(role[1].trim().toLowerCase()));
  const complete = interactiveRole && focusable && entries.some(([k, v]) => answersEnter(k) && !NO_OP.test(v));
  const component = !/^[a-z][a-z0-9]*$/.test(name);
  let kind = null;
  if (clicked && !complete) {
    if (component) kind = namedForControl(name) ? 'assumed' : 'component';
    else if (name === 'a' || name === 'area') kind = DESTINATION.some((d) => find(d)) ? null : 'no-href';
    else if (!CONTROLS.has(name)) kind = 'element';
  }
  return { name, kind, tabindex: value('tabindex') };
}

const MESSAGES = {
  element: (n) => `<${n}> has a click or pointer handler and is not a control`,
  'no-href': (n) => `<${n}> has a click or pointer handler and no href, so a keyboard cannot reach it`,
  component: (n) => `<${n}> is a component with a click or pointer handler on its host: check that it renders a control, or give the host a role, tabindex="0" and an Enter handler`,
};

/** Angular host listeners: a click on the host needs a role, a tab stop and Enter on the same host. */
function scanHostListeners(file, text) {
  const clicks = [...text.matchAll(new RegExp(`@HostListener\\(\\s*['"](${POINTER})['"]|['"]\\((${POINTER})\\)['"]\\s*:`, 'g'))];
  if (clicks.length === 0) return [];
  const role = /\brole['"]?\s*:\s*['"](\w+)['"]/.exec(text)?.[1];
  const complete = (role ? ROLES.has(role) : /HostBinding\(\s*['"]attr\.role['"]/.test(text))
    && /\btab[iI]ndex['"]?\s*:\s*['"]?\d|HostBinding\(\s*['"](attr\.)?tab[iI]ndex['"]/.test(text)
    && /HostListener\(\s*['"]key(down|up|press)(\.enter)?['"]|['"]\(key(down|up|press)(\.enter)?\)['"]\s*:/.test(text);
  return complete ? [] : clicks.map((m) => `${file}:${lineAt(text, m.index)}  the host listens for click and is not a control (no role, tab stop and Enter on the host)  [SC 2.1.1 Keyboard (A)]`);
}

function scanMarkup(file, raw) {
  const text = raw.replace(/<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}/g, blank);
  const html = /\.html?$/.test(file);
  const found = [];
  const assumed = [];
  for (const m of text.matchAll(/<([A-Za-z][\w.:-]*)(?=[\s/>])/g)) {
    const judged = judgeTag(m[1], readTag(text, m.index + m[0].length), html);
    const at = `${file}:${lineAt(text, m.index)}`;
    if (judged.kind === 'assumed') assumed.push(`assumed  <${judged.name}> at ${at}: named for a control, so taken to render one; check that it does`);
    else if (judged.kind) found.push(`${at}  ${MESSAGES[judged.kind](judged.name)}  [SC 2.1.1 Keyboard (A)]`);
    if (/^[1-9]\d*$/.test(judged.tabindex ?? '')) found.push(`${at}  tabindex="${judged.tabindex}" changes the focus order  [SC 2.4.3 Focus Order (A)]`);
  }
  if (/\.[jt]s$/.test(file)) found.push(...scanHostListeners(file, text));
  return { found, assumed };
}

function readAll(files, scan) {
  const out = { found: [], assumed: [], unreadable: [] };
  for (const f of files) {
    let text;
    try { text = readFileSync(f, 'utf8'); } catch (e) { out.unreadable.push(`${f} (${e.code ?? e.message})`); continue; }
    const r = scan(f, text);
    out.found.push(...(Array.isArray(r) ? r : r.found));
    out.assumed.push(...(r.assumed ?? []));
  }
  return out;
}

function main(roots) {
  let files;
  try {
    if (roots.length === 0) throw new Error('usage: static-scan.mjs <folder or file> [more ...]');
    files = [...new Set(roots.flatMap(filesOf))];
  } catch (e) {
    console.error(visibleLine(`could not measure: ${e.message}`));
    return 2;
  }
  const markup = files.filter((f) => MARKUP.has(extname(f)) && !/\.(d|test|spec)\.[jt]sx?$/.test(f));
  const styles = files.filter((f) => STYLES.has(extname(f)));
  if (markup.length + styles.length === 0) {
    console.error('could not measure: no HTML, JSX, TSX, Vue, Svelte, Astro, Angular or CSS file was found');
    return 2;
  }
  const a = readAll(markup, scanMarkup);
  const b = readAll(styles, scanStyles);
  const found = [...a.found, ...b.found];
  const unreadable = [...a.unreadable, ...b.unreadable];
  found.forEach((f) => console.log(visibleLine(f)));
  unreadable.forEach((f) => console.error(visibleLine(`could not read: ${f}`)));
  a.assumed.forEach((line) => console.log(visibleLine(line)));
  const assumed = a.assumed.length ? `; ${a.assumed.length} component hosts named for a control were assumed to render one` : '';
  console.log(`read ${markup.length - a.unreadable.length} template or script files and ${styles.length - b.unreadable.length} stylesheets: ${found.length} candidates to judge${assumed}`);
  if (found.length) return 1;
  return unreadable.length ? 2 : 0;
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
