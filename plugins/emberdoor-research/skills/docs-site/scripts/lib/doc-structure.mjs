/**
 * Names, folders and front matter of the documents of a project (ROADMAP M138, REQ-ADOPT-023). Nothing here
 * happens unless the project asked for it in `research.documents`: `names`, `layout`, `frontMatter`. Pure; no I/O.
 *
 * The rule in a doubt is that the document stays where it is. A value nobody wrote is never made up: an added key
 * is empty, except a title that the document itself states.
 */
import path from 'node:path';
import { CouldNotMeasure, globToRegExp } from './doc-detect.mjs';
import { headingOf, readDocument } from './markdown.mjs';

const posix = path.posix;
const escaped = (text) => text.replace(/[.+*?^${}()|[\]\\]/g, '\\$&');

const words = (stem) => stem.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2').replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2').toLowerCase().split(/[\s_-]+/).filter(Boolean);
const STYLES = { 'kebab-case': (stem) => words(stem).join('-'), 'snake_case': (stem) => words(stem).join('_') };

/** A file name in one of the styles; dots stay, so `guide.it.md` and `v1.2` keep their parts. */
export function nameOf(name, style) {
  const ext = posix.extname(name);
  const stem = STYLES[style](name.slice(0, name.length - ext.length));
  return stem ? stem + ext : name;
}

const KNOWN = new Set(['readme', 'changelog', 'changes', 'history', 'news', 'contributing', 'code_of_conduct', 'code-of-conduct', 'security', 'support',
  'governance', 'maintainers', 'authors', 'contributors', 'codeowners', 'license', 'licence', 'copying', 'notice', 'index', 'summary', 'home', '404',
  'claude', 'agents', 'gemini', 'skill', 'memory', 'copilot-instructions', 'pull_request_template', 'issue_template', 'funding']);

/** Why a tool or a host may look for this file by its name, or null. */
export function foundByName(rel) {
  const parts = rel.split('/');
  const stem = parts.at(-1).split('.')[0];
  if (parts.some((p) => p.startsWith('.'))) return 'it is in a folder whose name starts with a dot';
  if (KNOWN.has(stem.toLowerCase()) || /^[A-Z][A-Z0-9_-]{2,}$/.test(stem) || stem.startsWith('_')) return `tools and hosts look for ${parts.at(-1)}`;
  if (!/^docs?\//.test(rel) && parts.slice(0, -1).some((p) => ['agents', 'commands', 'skills', '_posts', '_drafts'].includes(p))) return 'a tool reads every file of its folder';
  return null;
}

/** The settings of this file, checked. */
export function structureOf({ names, layout, frontMatter }) {
  const refuse = (key, why) => { throw new CouldNotMeasure(`research.documents.${key} ${why}`); };
  if (names !== undefined && !Object.hasOwn(STYLES, String(names))) refuse('names', `must be one of ${Object.keys(STYLES).join(', ')}`);
  if (layout !== undefined) {
    if (layout === null || typeof layout !== 'object' || Array.isArray(layout)) refuse('layout', 'must map a pattern of paths to a folder');
    for (const folder of Object.values(layout)) {
      const parts = typeof folder === 'string' ? folder.split('/') : [''];
      if (parts.some((p) => !p || p.startsWith('.')) || /[\\:\x00-\x1f\x7f-\x9f]/.test(folder)) refuse('layout', 'must name folders inside the project, with no `..` and no name that starts with a dot');
    }
  }
  if (frontMatter !== undefined && !(Array.isArray(frontMatter) && frontMatter.every((k) => typeof k === 'string' && /^[A-Za-z][\w-]*$/.test(k)))) refuse('frontMatter', 'must be a list of key names');
  return { names, layout: layout ?? {}, frontMatter: frontMatter ?? [] };
}

/** Where a document goes: the first pattern of the layout that fits gives the folder, the style gives the name. */
export function movesOf(rel, { names, layout = {} }) {
  const folder = Object.entries(layout).find(([glob]) => globToRegExp(glob).test(rel))?.[1];
  const dir = folder === undefined || rel.startsWith(`${folder}/`) ? posix.dirname(rel) : folder;
  return posix.join(dir, names ? nameOf(posix.basename(rel), names) : posix.basename(rel));
}

const decoded = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

/** The target of a link in `from` after the documents in `moves`, `from` among them, changed their place. */
export function retarget(from, moves) {
  const [dir, dirAfter] = [from, moves.get(from) ?? from].map((p) => posix.dirname(p));
  return (target) => {
    if (/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(target)) return target;
    const [, file, tail] = /^([^#?]*)([#?].*)?$/.exec(target);
    if (!file) return target;
    const plain = decoded(file);
    const at = posix.normalize(posix.join(dir, plain));
    // A site may link a page without its ending.
    const ending = ['', '.md', '.mdx'].find((e) => moves.has(at + e));
    if (ending === undefined && dir === dirAfter) return target;
    const moved = ending === undefined ? at : moves.get(at + ending);
    const next = ending ? moved.slice(0, moved.length - posix.extname(moved).length) : moved;
    let to = dir === dirAfter && posix.dirname(next) === posix.dirname(at) ? plain.slice(0, plain.length - posix.basename(plain).length) + posix.basename(next) : posix.relative(dirAfter, next) || '.';
    if (plain.endsWith('/') && !to.endsWith('/')) to += '/';
    if (plain.startsWith('./') && !to.startsWith('.')) to = `./${to}`;
    return (plain === file ? to : encodeURI(to)) + (tail ?? '');
  };
}

/** What in a document would lead elsewhere from another folder and is not a Markdown link, or null. */
export function tiedToFolder(text) {
  const { prose, blocks } = readDocument(text);
  if (/(?:src|href)\s*=\s*["']?(?![a-z][a-z0-9+.-]*:|[/#"'{])[^\s>]/i.test(prose)) return 'an HTML link to a file beside it';
  if (/^(?:import|export)\b[^\n]*['"]\.{1,2}\//m.test(blocks)) return 'an import of a file beside it';
  return /--8<--|\{%-?\s*include|\{\{#(?:include|playground)|^!include\b/m.test(blocks) ? 'text included from another file' : null;
}

/** The one first-level heading of a document when it is plain words, or null. */
function titleOf(text) {
  const lines = readDocument(text).blocks.split('\n');
  const found = lines.flatMap((line, i) => {
    const h = headingOf(line);
    if (h) return h.level === 1 ? [h.text] : [];
    return /^=+[ \t]*$/.test(lines[i + 1] ?? '') && line.trim() ? [line.trim()] : [];
  });
  return found.length === 1 && /^[^`*_[\]<>\\{}&]+$/.test(found[0]) ? found[0] : null;
}

/** `{ text, added: [{ key, value }] }` with each missing key added, or `{ left }` with the reason. */
export function withKeys(source, keys) {
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : '';
  const text = source.slice(bom.length);
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  if (/^(\+\+\+|;;;|---\w)/.test(lines[0])) return { left: 'its front matter is not YAML' };
  const opens = lines[0].trimEnd() === '---';
  const close = opens ? lines.findIndex((l, i) => i > 0 && /^(?:---|\.\.\.)[ \t]*$/.test(l)) : -1;
  const body = lines.slice(1, Math.max(1, close));
  const top = body.filter((l) => l.trim() && !/^[\s#]|^- /.test(l));
  if (opens && (close < 0 || top.some((l) => !/^[^:]+:(\s|$)/.test(l)))) return { left: 'it starts with a line of dashes that is not front matter' };
  const present = new Set(top.map((l) => l.slice(0, l.indexOf(':')).trim().replace(/^(["'])(.*)\1$/, '$2')));
  const added = keys.filter((k) => !present.has(k)).map((key) => ({ key, value: key === 'title' ? titleOf(text) : null }));
  if (!added.length) return { text: source, added };
  const fresh = added.map(({ key, value }) => (value === null ? `${key}:` : `${key}: ${JSON.stringify(value)}`));
  const out = opens ? [...lines.slice(0, close), ...fresh, ...lines.slice(close)] : ['---', ...fresh, '---', '', ...lines];
  return { text: bom + out.join(eol), added };
}

const SITE_FILE = new RegExp([
  /(^|\/)(mkdocs|antora|_toc|_config)\.ya?ml$/, /(^|\/)(docusaurus|astro)\.config\.[cm]?[jt]s$/, /(^|\/)sidebars\.([cm]?[jt]s|json)$/, /(^|\/)\.vitepress\/config\.[cm]?[jt]s$/,
  /(^|\/)(conf\.py|book\.toml|docs\.json|mint\.json|package\.json|pyproject\.toml|setup\.(py|cfg)|MANIFEST\.in|Cargo\.toml|[Mm]akefile|CODEOWNERS)$/,
  /\.(gemspec|csproj)$/, /^\.github\/workflows\/[^/]+\.ya?ml$/,
].map((r) => r.source).join('|'));
/** Files that build or lay out a site or a package: a path in them is changed with the document. */
export const isSiteFile = (rel) => SITE_FILE.test(rel);

/** The folders a path in this file may start from, the likeliest first, and whether it may lack its ending. */
function basesOf(file, text) {
  const dir = posix.dirname(file);
  const name = posix.basename(file);
  const under = (sub) => posix.normalize(posix.join(dir, sub)).replace(/\/$/, '');
  const own = /^mkdocs\./.test(name) ? [under(/^docs_dir:\s*['"]?([\w./-]+)/m.exec(text)?.[1] ?? 'docs')]
    : /^(docusaurus|sidebars)\b/.test(name) ? [under('docs')] : /^astro\./.test(name) ? [under('src/content/docs')] : [];
  return { bases: [...new Set([...own, dir, '.'])], bare: own.length > 0 || /^(_toc|docs|mint)\./.test(name) };
}

/**
 * The references to moved documents in a build or site file: `{ text, rest, count }`. `rest` is the text without
 * them, to see what still names a document. A spelling that may mean two files is not touched.
 */
export function referencesIn(file, text, moves, paths) {
  const { bases, bare } = basesOf(file, text);
  const spelled = new Map();
  for (const [old, next] of moves) {
    for (const base of bases) {
      const from = posix.relative(base, old);
      const to = posix.relative(base, next);
      if (from.startsWith('..') || (to.startsWith('..') && base !== posix.dirname(file)) || !/^[\p{L}\p{N}_./-]+$/u.test(to)) continue;
      if (bases.some((b) => { const other = posix.normalize(posix.join(b, from)); return other !== old && paths.has(other); })) continue;
      if (!spelled.has(from)) spelled.set(from, to);
      const cut = (p) => p.slice(0, p.length - posix.extname(p).length);
      if (bare) for (const q of ['"', "'"]) if (!spelled.has(q + cut(from) + q)) spelled.set(q + cut(from) + q, q + cut(to) + q);
    }
  }
  if (!spelled.size) return { text, rest: text, count: 0 };
  const any = [...spelled.keys()].sort((a, b) => b.length - a.length).map(escaped).join('|');
  const re = new RegExp(`(?<![\\p{L}\\p{N}_./-])((?:\\.?/)?)(${any})(?![\\p{L}\\p{N}_/-]|\\.[\\p{L}\\p{N}])`, 'gu');
  let count = 0;
  const changed = text.replace(re, (_, lead, was) => { count += 1; return lead + spelled.get(was); });
  return { text: changed, rest: text.replace(re, ''), count };
}

/** The first line that may still lead to a page by its address or its name without an ending, or null. */
export function namedWithoutEnding(texts, rel) {
  const stem = escaped(posix.basename(rel, posix.extname(rel)));
  const address = new RegExp(`/${stem}(?=/?(?:[)'"\`#?\\s>\\]]|$))`);
  const quoted = new RegExp(`(['"])(?:[\\w./-]*/)?${stem}\\1`);
  for (const [file, text] of texts) {
    if (file === rel) continue;
    const at = text.split('\n').findIndex((l) => address.test(l) || (isSiteFile(file) && quoted.test(l)));
    if (at >= 0) return `${file}:${at + 1}`;
  }
  return null;
}

/** The map of old to new paths after one more run: a document moved twice keeps every older name. */
export function pathMap(before, moves) {
  const all = [...Object.entries(before).map(([from, to]) => [from, moves.get(to) ?? to]), ...moves];
  return Object.fromEntries(all.filter(([from, to]) => from !== to).sort(([a], [b]) => (a < b ? -1 : 1)));
}
