/** The checks of doc-consistency.mjs. Each returns findings without a severity: the caller adds it. */
import fs from 'node:fs';
import path from 'node:path';
import { anchorsOf, headingsOf, linksOf, maskLinkTargets, normaliseAnchor, readDocument } from './markdown.mjs';

const SKIPPED_DIRS = new Set(['.git', 'node_modules']);
const IS_MARKDOWN = /\.mdx?$/i;
const INDEX_NAMES = ['README.md', 'README.mdx', 'index.md', 'index.mdx'];

/** Every Markdown file below root that is not excluded, with the views the checks need. */
export function loadTree(root, config) {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) ? [] : walk(full);
    return entry.isFile() && IS_MARKDOWN.test(entry.name) ? [full] : [];
  });
  const names = walk(root).map((full) => path.relative(root, full).split(path.sep).join('/'));
  return new Map(names.filter((n) => !config.isExcluded(n)).sort()
    .map((name) => [name, readDocument(fs.readFileSync(path.join(root, name), 'utf8'))]));
}

/** The same views for texts the caller has: no folder is listed. */
export const treeOf = (texts) => new Map([...texts].filter(([name]) => IS_MARKDOWN.test(name)).sort(([a], [b]) => (a < b ? -1 : 1))
  .map(([name, text]) => [name, readDocument(text)]));

const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

/** existsSync that also compares the case of every segment below root, as a Linux server would. */
function exactPathChecker(root) {
  const listings = new Map();
  const has = (dir, name) => {
    if (!listings.has(dir)) listings.set(dir, new Set(fs.readdirSync(dir).map((n) => n.normalize('NFC'))));
    return listings.get(dir).has(name.normalize('NFC'));
  };
  return (full) => {
    if (!fs.existsSync(full)) return false;
    const relative = path.relative(root, full);
    if (relative.startsWith('..') || path.isAbsolute(relative)) return true;
    const segments = relative.split(path.sep).filter(Boolean);
    return segments.every((name, i) => has(path.join(root, ...segments.slice(0, i)), name));
  };
}

function resolveLink(root, file, target) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//')) return { kind: 'external' };
  if (target.startsWith('/')) return { kind: 'absolute' };
  const hash = target.indexOf('#');
  const pathPart = decode((hash === -1 ? target : target.slice(0, hash)).replace(/\?.*$/, ''));
  const full = pathPart === '' ? path.join(root, file) : path.resolve(root, path.dirname(file), pathPart);
  return {
    kind: 'relative',
    full,
    name: path.relative(root, full).split(path.sep).join('/'),
    fragment: hash === -1 ? '' : normaliseAnchor(decode(target.slice(hash + 1))),
  };
}

/** Resolves every link once; the link, anchor and orphan checks read the result. */
export function readLinks(root, tree) {
  const exists = exactPathChecker(root);
  return [...tree].flatMap(([file, doc]) => linksOf(doc.prose).map(({ target, line }) => {
    const link = resolveLink(root, file, target);
    return { file, line, target, ...link, exists: link.kind === 'relative' && exists(link.full) };
  }));
}

export function checkLinks(links) {
  return links.filter((l) => l.kind === 'relative' && !l.exists)
    .map(({ file, line, target }) => ({ file, line, message: `${target} does not exist` }));
}

export function checkAnchors(tree, links) {
  const cache = new Map();
  const anchors = (name) => {
    if (!cache.has(name)) cache.set(name, anchorsOf(tree.get(name).blocks));
    return cache.get(name);
  };
  return links
    .filter((l) => l.exists && l.fragment !== '' && tree.has(l.name) && !anchors(l.name).has(l.fragment))
    .map(({ file, line, target, name }) => ({ file, line, message: `${target}: no heading or id in ${name} has that anchor` }));
}

/** The documents a link leads to: the file, or the index of the directory it names. */
function destinations(tree, name) {
  if (tree.has(name)) return [name];
  const base = name === '' ? '' : `${name}/`;
  return INDEX_NAMES.map((n) => base + n).filter((n) => tree.has(n));
}

function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return groups;
}

export function checkOrphans(tree, links, config) {
  const outgoing = groupBy(links.filter((l) => l.exists), (l) => l.file);
  const entries = [...tree.keys()].filter(config.isEntry);
  const reached = new Set(entries);
  // A Set is iterated in insertion order and sees what is added during the loop.
  for (const file of reached) {
    for (const link of outgoing.get(file) ?? []) {
      for (const next of destinations(tree, link.name)) reached.add(next);
    }
  }
  return [...tree.keys()].filter((name) => !reached.has(name))
    .map((file) => ({ file, line: 1, message: `not reachable by links from ${entries.join(', ')}` }));
}

const idAt = (start, family) => new RegExp(`${start}${family.prefixSource}(\\d+)(?!\\d)`);

const DEFINERS = {
  'file-name': (family, file) => {
    const m = new RegExp(`^(?:${family.prefixSource})?(\\d+)(?!\\d)`).exec(path.posix.basename(file));
    return m ? [{ digits: m[1], line: 1 }] : [];
  },
  heading: (family, file, doc) => headingsOf(doc.blocks).flatMap(({ text, line }) => {
    const m = idAt('^[*_`\\[]*', family).exec(text);
    return m ? [{ digits: m[1], line }] : [];
  }),
  'table-row': (family, file, doc) => doc.blocks.split('\n').flatMap((row, i) => {
    const m = idAt('^\\s*\\|\\s*[*_`\\[]*', family).exec(row);
    return m ? [{ digits: m[1], line: i + 1 }] : [];
  }),
};

/** Every definition of a family in file order: { id, number, file, line }. */
export function definitionsOf(tree, family) {
  return [...tree].filter(([file]) => family.inFamily(file))
    .flatMap(([file, doc]) => DEFINERS[family.definedBy](family, file, doc)
      .map(({ digits, line }) => ({ id: family.prefix + digits, number: Number(digits), file, line })));
}

export function checkDuplicateIds(definitions) {
  return [...groupBy(definitions, (d) => d.number).values()].flatMap(([first, ...again]) => again
    .map(({ id, file, line }) => ({ file, line, message: `${id} is already defined at ${first.file}:${first.line}` })));
}

/**
 * Only a range that starts at the first id claims the whole family: `REQ-0040…0043` in an index is
 * a legitimate sub-range, `R-01…R-23` is wrong as soon as R-24 exists.
 */
export function checkRanges(tree, config, family, definitions) {
  const first = definitions.reduce((a, d) => Math.min(a, d.number), Infinity);
  const last = definitions.reduce((a, d) => (d.number > a.number ? d : a));
  const p = family.prefixSource;
  const range = new RegExp(`(?<![\\p{L}\\p{N}])${p}(\\d+)[\`*]*\\s*(?:…|\\.{2,3}|[–—-])\\s*[\`*]*(?:${p})?(\\d+)(?!\\d)`, 'gu');
  const isIndex = (file) => config.isEntry(file) || INDEX_NAMES.includes(path.posix.basename(file));
  return [...tree].filter(([file]) => isIndex(file))
    .flatMap(([file, doc]) => doc.blocks.split('\n').flatMap((text, i) => [...text.matchAll(range)]
      .filter((m) => Number(m[1]) <= first && Number(m[2]) !== last.number)
      .map((m) => ({ file, line: i + 1, message: `"${m[0]}" is out of date: the last ${family.name} defined is ${last.id}` }))));
}

const explain = (t) => `"${t.label}" is retired: ${t.reason}${t.replacement ? `; use "${t.replacement}"` : ''}`;

/** Code is searched on purpose: a command that names a retired tool is the worst place for it. */
export function checkTerms(tree, terms) {
  return [...tree].flatMap(([file, doc]) => {
    const active = terms.filter((t) => !t.isAllowed(file));
    if (active.length === 0) return [];
    return maskLinkTargets(doc.raw).split('\n').flatMap((text, i) => active
      .filter((t) => t.expression.test(text))
      .map((t) => ({ file, line: i + 1, message: explain(t) })));
  });
}
