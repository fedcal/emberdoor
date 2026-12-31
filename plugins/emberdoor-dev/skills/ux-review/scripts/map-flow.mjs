#!/usr/bin/env node
// Emberdoor: the screens of a flow and what each one asks, read from the source of any stack.
// Apache-2.0. Node >= 22, standard library only. Reads files, changes none.
//
// Usage: node map-flow.mjs [folder] [--flow /checkout] [--exclude <path>]...
//
// Routes: Angular, React Router and Vue Router objects, `<Route>` elements, the route file of React Router 7; pages by file in Next.js, Nuxt, SvelteKit,
// Remix and Astro; and, with none of these, every server template that holds a form. For each screen it follows the
// components it imports by a relative path, and counts fields, required fields, choices and confirmations.
//
// Exit codes: 0 every screen was read, 2 no screen was found, or the file of one was not.

import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { readTag } from '../../audit-accessibility/scripts/static-scan.mjs';
import { leftOut, listFiles, parseOptions, pathMatcher, rootProblem } from '../../find-existing-code/scripts/sources.mjs';
import { startedDirectly } from '../../../lib/entry.mjs';
import { flat } from '../../../lib/printable.mjs';

const CODE = /\.(html?|jsx?|tsx?|mjs|mts|vue|svelte|astro|blade\.php|twig|jinja2?|j2|erb|haml|cshtml|razor|jsp|ftl|hbs|ejs|njk)$/;
const TEMPLATE = /\.(blade\.php|twig|jinja2?|j2|erb|cshtml|jsp|ftl|hbs|ejs|njk)$|(^|\/)(templates|views)\/.*\.html$/;
const DEPTH = 4;
const CHOICES_SHOWN = 4;

const tidy = (route) => `/${route}`.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1');
const bracket = (s) => s.replace(/\[\[?\.{0,3}([^\]]+)\]\]?/g, ':$1');
/** Pages that are files: the pattern, and how the name becomes an address. */
const FILE_ROUTES = [
  [/(?:^|\/)routes\/((?:.*\/)?)\+page\.svelte$/, (m) => bracket(m[1].replace(/\([^)]*\)\//g, ''))],
  [/(?:^|\/)app\/((?:.*\/)?)page\.[jt]sx?$/, (m) => bracket(m[1].replace(/\([^)]*\)\//g, ''))],
  [/(?:^|\/)pages\/(?!api\/|_)((?:.*\/)?[^/_][^/]*)\.(?:[jt]sx|vue|astro)$/, (m) => bracket(m[1].replace(/(^|\/)index$/, '$1'))],
  [/(?:^|\/)app\/routes\/([^/]+)\.[jt]sx$/, (m) => m[1].replace(/^_index$/, '').replace(/\$/g, ':').replace(/\./g, '/')],
];

const resolveImport = (files, from, spec) => {
  const base = path.posix.join(path.posix.dirname(from), spec);
  return ['', '.ts', '.tsx', '.js', '.jsx', '.vue', '.svelte', '.component.ts', '/index.ts', '/index.tsx', '/index.js', '/index.jsx'].map((e) => base + e).find((f) => files.has(f)) ?? null;
};

/** The file a name was imported from in this text. */
function importedFrom(text, name) {
  const m = new RegExp(`import\\s+(?:type\\s+)?[^;'"]*\\b${name}\\b[^;'"]*from\\s*['"]([^'"]+)['"]`).exec(text) ?? new RegExp(`\\b${name}\\s*=\\s*(?:lazy\\(\\s*)?(?:\\(\\)\\s*=>\\s*)?import\\(\\s*['"]([^'"]+)['"]`).exec(text);
  return m?.[1] ?? null;
}

const closing = (text, open) => { let depth = 0; for (let i = open; i < text.length; i += 1) { if (text[i] === '{') depth += 1; if (text[i] === '}' && (depth -= 1) === 0) return i; } return text.length; };

/** Route objects, nested ones joined to their parent. A redirect or a layout with children and no view of its own is no screen. */
function objectRoutes(file, text, files, from = 0, to = text.length, parent = '') {
  const out = [];
  const re = /\{\s*(?:[\w]+\s*:\s*(?:'[^']*'|"[^"]*"|\w+)\s*,\s*)*path\s*:\s*(['"`])([^'"`]*)\1/g;
  re.lastIndex = from;
  for (let m = re.exec(text); m && m.index < to; m = re.exec(text)) {
    const end = closing(text, m.index);
    const body = text.slice(m.index, end);
    const route = m[2].startsWith('/') ? m[2] : `${parent}/${m[2]}`;
    const children = /\bchildren\s*:\s*\[/.exec(body);
    const own = children ? body.slice(0, children.index) : body;
    const lazy = /\b(?:loadComponent|loadChildren|component|Component|lazy|element)\s*[:=(][^;]*?\bimport\(\s*['"]([^'"]+)['"]/.exec(own)?.[1];
    const named = /\b(?:component|Component|element|element\s*:\s*<)\s*:?\s*<?\s*([A-Z]\w*)/.exec(own)?.[1];
    const spec = lazy ?? (named && importedFrom(text, named));
    if (spec || named) out.push({ route: tidy(route), file: spec ? resolveImport(files, file, spec) : null, name: named ?? spec });
    if (children) out.push(...objectRoutes(file, text, files, m.index + children.index, end, route));
    re.lastIndex = end;
  }
  return out;
}

function elementRoutes(file, text, files) {
  return [...text.matchAll(/<Route\b(?=[^>]*\bpath=)/g)].flatMap((m) => {
    const attributes = readTag(text, m.index + m[0].length);
    const name = /<\s*([A-Z]\w*)/.exec(attributes.get('element') ?? '')?.[1] ?? attributes.get('component') ?? attributes.get('Component');
    const spec = name && importedFrom(text, name);
    return name ? [{ route: tidy(attributes.get('path')), file: spec ? resolveImport(files, file, spec) : null, name }] : [];
  });
}

/** The route file of React Router 7: `index("home.tsx")`, `route("about", "about.tsx", [children])`, `...prefix("shop", [...])`. */
function callRoutes(file, text, files, from = 0, to = text.length, parent = '') {
  const out = [];
  const re = /\b(route|index|layout|prefix)\(\s*(?:(['"`])([^'"`]*)\2|null)\s*(?:,\s*(['"`])([^'"`]*)\4)?/g;
  re.lastIndex = from;
  for (let m = re.exec(text); m && m.index < to; m = re.exec(text)) {
    let end = m.index + m[1].length;
    for (let depth = 0; end < text.length; end += 1) { if (text[end] === '(') depth += 1; if (text[end] === ')' && (depth -= 1) === 0) break; }
    const named = m[1] === 'route' || m[1] === 'prefix';
    const address = named ? `${parent}/${m[3] ?? ''}` : parent;
    const view = m[1] === 'route' ? m[5] : m[1] === 'index' ? m[3] : null;
    if (view) out.push({ route: tidy(address), file: resolveImport(files, file, view), name: view });
    out.push(...callRoutes(file, text, files, m.index + m[0].length, end, address));
    re.lastIndex = end;
  }
  return out;
}

export function findScreens(files, read) {
  const all = new Set(files);
  const byFile = files.flatMap((f) => { for (const [re, address] of FILE_ROUTES) { const m = re.exec(f); if (m) return [{ route: tidy(address(m)), file: f, name: f }]; } return []; });
  const byCode = files.filter((f) => /\.([jt]sx?|mjs|mts)$/.test(f)).flatMap((f) => {
    const text = read(f);
    if (/['"]@react-router\/dev\/routes['"]/.test(text)) {
      const names = new Map([...text.matchAll(/\bconst\s+(\w+)\s*=\s*('[^'\n]*'|"[^"\n]*")/g)].map((m) => [m[1], m[2]]));
      return callRoutes(f, text.replace(/(?<=[(,]\s*)[A-Za-z_]\w*(?=\s*[,)])/g, (name) => names.get(name) ?? name), all);
    }
    if (!/\bpath\s*[:=]/.test(text) || !/rout/i.test(f + text)) return [];
    return [...objectRoutes(f, text, all), ...elementRoutes(f, text, all)];
  });
  const found = byCode.length ? byCode : byFile;
  if (found.length) return found;
  return files.filter((f) => TEMPLATE.test(f) && /<form\b/i.test(read(f))).map((f) => ({ route: f, file: f, name: f }));
}

/** A screen file with its template and the components it imports by a relative path. */
function partsOf(start, files, read) {
  const seen = new Set();
  let edge = [start];
  for (let i = 0; i < DEPTH && edge.length; i += 1) {
    const next = [];
    for (const f of edge) {
      if (seen.has(f)) continue;
      seen.add(f);
      const text = read(f);
      const template = /templateUrl\s*:\s*['"]([^'"]+)['"]/.exec(text)?.[1];
      const specs = [template, ...[...text.matchAll(/import\s[^;'"]*from\s*['"](\.[^'"]+)['"]/g)].map((m) => m[1]), ...[...text.matchAll(/\{%-?\s*include\s+['"]([^'"]+)['"]/g)].map((m) => m[1])].filter(Boolean);
      for (const s of specs) { const hit = resolveImport(files, f, s) ?? [...files].find((x) => x.endsWith(`/${s}`)); if (hit && CODE.test(hit) && !/\.(test|spec|stories)\./.test(hit) && !/rout(es|er|ing)/i.test(path.basename(hit))) next.push(hit); }
    }
    edge = next;
  }
  return [...seen];
}

/** The text a person reads: no tags, no values, no control flow of a template. */
const words = (s) => s.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<\/?[A-Za-z](?:"[^"]*"|'[^']*'|[^>"'])*>/g, ' ').replace(/&\w+;/g, ' ').replace(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g, ' ').replace(/@(?:else\s+)?(?:if|for|switch|case|defer)\s*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)|@(?:else|empty|default|placeholder)\b/g, ' ').replace(/[{}]/g, ' ').replace(/\s+/g, ' ').trim();
const NO_FIELD = /^(hidden|submit|button|reset|image)$/;

/** What a text of markup asks of a person. */
export function asksOf(text) {
  const clean = text.replace(/<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}/g, ' ');
  const out = { fields: 0, required: 0, choices: [], confirmations: 0 };
  for (const m of clean.matchAll(/<(input|select|textarea|[A-Z]\w*(?:Field|Input|Select|Textarea|Picker)|mat-select)(?=[\s/>])/g)) {
    const attributes = readTag(clean, m.index + m[0].length);
    const type = (attributes.get('type') ?? '').replace(/^['"]|['"]$/g, '');
    if (type === 'submit' && attributes.get('value')) out.choices.push(attributes.get('value'));
    if (NO_FIELD.test(type)) continue;
    out.fields += 1;
    if ([...attributes.keys()].some((k) => /^(\[?required\]?|:required|aria-required)$/i.test(k))) out.required += 1;
  }
  for (const m of clean.matchAll(/<(?:button|Button|a\b[^>]*\bmat-button)\b(?:"[^"]*"|'[^']*'|[^>{"']|\{(?:[^{}]|\{[^{}]*\})*\})*>([\s\S]*?)<\/(?:button|Button|a)>/g)) { const label = words(m[1]); if (label) out.choices.push(label.slice(0, 30)); }
  out.confirmations = [...clean.matchAll(/\bconfirm\(|<dialog\b|role="(?:alert)?dialog"|\bMatDialog\b|<(?:Alert)?Dialog\b/g)].length;
  return out;
}

export function mapFlow(root, { flow = '', exclude = [] } = {}) {
  const drop = exclude.map(pathMatcher);
  const files = listFiles(root).files.map((f) => f.replaceAll(path.sep, '/')).filter((f) => CODE.test(f) && !leftOut(f, { drop }) && !/\.(d|test|spec|stories)\.\w+$/.test(f) && existsSync(path.join(root, f)) && statSync(path.join(root, f)).size < 1024 * 1024);
  const cache = new Map();
  const read = (f) => { if (!cache.has(f)) cache.set(f, readFileSync(path.join(root, f), 'utf8')); return cache.get(f); };
  const all = new Set(files);
  const screens = [...new Map(findScreens(files, read).map((s) => [`${s.route} ${s.file}`, s])).values()].filter((s) => !flow || s.route === tidy(flow) || s.route.startsWith(`${tidy(flow)}/`) || (TEMPLATE.test(s.route) && s.route.includes(flow.replace(/^\//, ''))));
  return screens.map((s) => {
    if (!s.file) return { ...s, unread: true };
    const parts = partsOf(s.file, all, read);
    const asks = parts.map((f) => asksOf(read(f)));
    const sum = (k) => asks.reduce((n, a) => n + a[k], 0);
    return { ...s, parts, fields: sum('fields'), required: sum('required'), confirmations: sum('confirmations'), choices: [...new Set(asks.flatMap((a) => a.choices))] };
  });
}

const cell = (s) => s.replace(/\|/g, '/');

export function table(screens) {
  const rows = screens.map((s, i) => {
    if (s.unread) return `| ${i + 1} | ${cell(s.route)} | (the file of ${cell(s.name)} was not found) | ? | |`;
    const choice = s.choices.length ? `choose: ${s.choices.slice(0, CHOICES_SHOWN).join(' / ')}${s.choices.length > CHOICES_SHOWN ? ` and ${s.choices.length - CHOICES_SHOWN} more` : ''}` : 'no button found';
    return `| ${i + 1} | ${cell(s.route)} | ${cell(choice)}${s.confirmations ? `; ${s.confirmations} dialog(s)` : ''} | ${s.fields}${s.required ? ` (${s.required} marked required)` : ''} | |`;
  });
  return ['| # | Screen | What the user must decide | Inputs required | Can it be removed / deferred / defaulted / pre-filled? |', '|---|---|---|---|---|', ...rows].join('\n');
}

export function main(args) {
  try {
    const o = parseOptions(args, { values: { flow: '' }, lists: ['exclude'] });
    const root = o.rest[0] ?? '.';
    const problem = rootProblem(root);
    if (problem) throw new Error(problem);
    const screens = mapFlow(root, o);
    if (!screens.length) throw new Error(`no screen${o.flow ? ` under ${o.flow}` : ''} was found: no route of a known form, and no server template with a form`);
    console.log(table(screens).split('\n').map((l) => flat(l)).join('\n'));
    const unread = screens.filter((s) => s.unread);
    const total = (k) => screens.reduce((n, s) => n + (s[k] ?? 0), 0);
    console.log(`\n${screens.length} screen(s), ${total('fields')} field(s), ${total('confirmations')} dialog(s). Read from the source: the order, the conditions and the last column are for the reviewer.`);
    unread.forEach((s) => console.error(flat(`NOT READ  ${s.route}: the file of ${s.name} was not found`)));
    return unread.length ? 2 : 0;
  } catch (e) {
    console.error(flat(`could not map the flow: ${e.message}`));
    return 2;
  }
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
