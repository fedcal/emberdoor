/**
 * The tier that needs no library. Each extractor states what it cannot see, and `build` and
 * `status` print that statement: a graph that silently misses edges is worse than none.
 * An extractor returns raw records; resolving them against the file set happens in build.mjs.
 */
import { tokenize } from './lex.mjs';
import { redact } from './redact.mjs';
import { javaImports, pythonImports } from './extract-langs.mjs';
import { records } from './records.mjs';

/** `bin/www`, `configure`: the first line says whether it is source, see `readers`. */
const noEnding = (rel) => !/\.[^/]*$/.test(rel);
const FIRST_LINE = { 'js-imports': /^#!.*\b(?:node|bun|deno|tsx|ts-node)\b/, 'python-imports': /^#!.*(?:\bpython[\d.]*\b|\buv\s+run\b)/ };

export const EXTRACTORS = Object.freeze([
  {
    id: 'fs', version: '1', tier: 1, handles: () => true,
    blind: 'anything inside a file',
  },
  {
    id: 'js-imports', version: '1', tier: 1, handles: (rel) => /\.(?:[cm]?js|jsx|es6|[cm]?ts|tsx)$/i.test(rel) || noEnding(rel),
    blind: 'computed specifiers; aliases other than graph.aliases, tsconfig baseUrl and paths, package.json imports and $lib of SvelteKit; bundler resolution; generated code; other ways to load a file (new URL(), AMD, importScripts, require.context); imports in .vue, .svelte, .astro and HTML files; anything written after the first JSX tag of a file (not followed, counted); symbols and calls',
  },
  {
    id: 'python-imports', version: '1', tier: 1, handles: (rel) => /\.pyi?$/i.test(rel) || noEnding(rel),
    blind: 'importlib and __import__; modules outside the folders above the importer, their src and the packages of a monorepo that have a pyproject.toml or setup.py; whether such a folder is on the module path when the program runs; names a package re-exports; whether a name not in the tree is a library or a mistake; symbols and calls',
  },
  {
    id: 'java-imports', version: '1', tier: 1, handles: (rel) => /\.java$/i.test(rel),
    blind: 'classes used from the same package or by their full name, which need no import; wildcard imports (counted); reflection and injection by name; a class in a file of another name or folder; Kotlin, Scala and Groovy; symbols and calls',
  },
  {
    id: 'json-manifest', version: '1', tier: 1, handles: (rel) => /(?:^|\/)(?:package|[jt]sconfig[^/]*)\.json$|(?:^|\/)\.claude-plugin\/plugin\.json$/.test(rel),
    blind: 'manifests of other ecosystems (pom.xml, build.gradle, pyproject.toml, go.mod); the packages pnpm-workspace.yaml lists; export patterns with a wildcard',
  },
  {
    id: 'markdown', version: '1', tier: 1, handles: (rel) => /\.(?:md|mdx|markdown)$/i.test(rel),
    blind: 'meaning; links a site generator builds; underlined (setext) headings; imports inside MDX',
  },
  {
    id: 'records', version: '1', tier: 1, handles: (rel) => /\.(?:md|mdx|markdown)$/i.test(rel),
    blind: 'whether a record still holds or rules the file it names; a record that names no path; records kept in a tracker, a wiki or JSON; decisions outside a folder called adr or decisions, or without a number; requirements whose heading or front matter does not start with REQ-',
  },
  {
    id: 'yaml', version: '1', tier: 1, handles: (rel) => /\.ya?ml$/i.test(rel),
    blind: 'values assembled at run time; anything that is not the path of an existing file',
  },
]);

/** What each extractor runs on the text of a file. `fs` reads nothing. */
export const RUN = Object.freeze({ 'js-imports': jsImports, 'python-imports': pythonImports, 'java-imports': javaImports, 'json-manifest': jsonManifest, markdown, records: (...a) => records(...a), yaml });

/** The extractors that read a file, by its name and, when that has no ending, by its first line. */
export const readers = (rel, text) => EXTRACTORS.filter((x) => x.id !== 'fs' && x.handles(rel) && (!noEnding(rel) || FIRST_LINE[x.id].test((text ?? '').slice(0, 200).split('\n')[0])));

const MAX_RECORDS = 5000;
const MAX_CLAUSE = 2000;

/** Calls that load a file as an import does: by the word before the dot, or any word for `null`. */
const LOADERS = new Map([
  ['require', ['module']], ['resolve', ['require', 'meta']],
  ...['mock', 'doMock', 'dontMock', 'unmock', 'doUnmock', 'setMock', 'requireActual', 'requireMock', 'importActual', 'importMock'].map((name) => [name, ['jest', 'vi']]),
]);

const BEFORE_TAG = new Set(['(', '=', '>', '?', ':', '&', '|', ',', '{', ';', '}', 'return']);

export function jsImports(text, rel, check) {
  if (/^\s{0,100}<(?:\?xml|!DOCTYPE)/i.test(text)) return { error: 'XML, not source code' };
  const jsx = /\.(?:jsx|tsx|js)$/i.test(rel);
  const lexed = tokenize(text, { jsx, check });
  if (lexed.error) return { error: lexed.error };
  const { tokens: tk, hidden, unsure } = lexed;
  const found = [];
  const is = (k, v) => tk[k] !== undefined && tk[k].t !== 'str' && tk[k].v === v;
  // Text inside markup reads like code to a scanner. After the first tag of a file, or inside any
  // bracket for a static import, nothing proves that the words are an import.
  let depth = 0;
  let tagSeen = null; // the token of the first tag
  let at = 0; // the token being looked at
  // An escape is not decoded: such a specifier counts as computed.
  const add = (specifier, line, typeOnly = false, isStatic = false, folder = null, renamed = false) => {
    const unproven = tagSeen !== null || (isStatic && depth > 0) || at >= unsure.rest || (at >= unsure.first && unsure.lines.has(line));
    found.push({ specifier: specifier?.includes('\\') ? null : specifier, line, typeOnly, ...(unproven ? { unproven: true } : {}), ...(renamed ? { renamed: true } : {}), ...(specifier === null && folder ? { folder } : {}) });
  };
  /** A call that loads what its first argument names. Of a computed name the folder it starts with is kept. */
  const load = (k, line) => {
    const to = argument(k);
    if (to === undefined) return;
    const known = tk[k + 1]?.t === 'str' ? tk[k + 1].v : tk[k + 1]?.text;
    add(to, line, false, false, known?.slice(0, known.lastIndexOf('/') + 1));
  };
  /** Where the arguments of a call open, after a name that ends before `k`: `f(`, `f?.(` or `f<T>(`; -1 when it is no call. */
  const opens = (k) => {
    let j = k;
    if (is(k, '?') && is(k + 1, '.')) j = k + 2;
    else if (is(k, '<')) {
      let open = 0;
      for (; j < k + 60; j += 1) {
        if (is(j, '<')) open += 1;
        else if (is(j, '>') && !is(j - 1, '=') && (open -= 1) === 0) break;
      }
      j += 1;
    }
    return is(j, '(') ? j : -1;
  };
  // `const load = createRequire(import.meta.url)` and `const load = require`: from then on a call of `load` with a
  // relative path may be an import: a parameter or a variable of that name may stand before it. False when it loads
  // from somewhere else.
  const renamed = new Map();
  const nameGiven = (k) => (is(k - 1, '=') && tk[k - 2]?.t === 'id' ? tk[k - 2].v : null);
  const createRequire = (k, start) => {
    let end = k + 1;
    for (let open = 0; end < k + 200 && end < tk.length; end += 1) {
      if (is(end, '(')) open += 1;
      else if (is(end, ')') && (open -= 1) === 0) break;
    }
    const here = tk.slice(k + 1, end).some((t, i, all) => t.t === 'id' && (t.v === '__filename' || (t.v === 'url' && all[i - 2]?.v === 'meta')));
    if (is(end + 1, '(')) { if (here) load(end + 1, tk[k].line); else add(null, tk[k].line); } else if (nameGiven(start)) renamed.set(nameGiven(start), here);
  };
  /** The one string a call at `k` takes first, or null when it is computed; undefined when it takes nothing. */
  const argument = (k) => (tk[k + 1]?.t === 'str' && (is(k + 2, ')') || is(k + 2, ',')) ? tk[k + 1].v : is(k + 1, ')') ? undefined : null);

  /** The `from 'x'` that ends an import or export clause starting at `k`, without crossing a statement; false when it is too far away. */
  const fromClause = (k) => {
    let depth = 0;
    for (let j = k; j < tk.length; j += 1) {
      if (j === k + MAX_CLAUSE) return false;
      if (is(j, '{')) depth += 1;
      else if (is(j, '}')) depth -= 1;
      else if (is(j, 'from') && depth === 0 && tk[j + 1]?.t === 'str') return tk[j + 1];
      else if (is(j, ';') || is(j, '=') || is(j, '(') || (depth === 0 && (is(j, 'import') || is(j, 'export')))) return null;
    }
    return null;
  };

  for (let k = 0; k < tk.length && found.length <= MAX_RECORDS; k += 1) {
    if (k % 1024 === 0) check?.();
    at = k;
    if (tk[k].t === 'punct') {
      if (tk[k].v === '{' || tk[k].v === '(') depth += 1;
      else if (tk[k].v === '}' || tk[k].v === ')') depth -= 1;
      else if (jsx && tk[k].v === '<' && (k === 0 || BEFORE_TAG.has(tk[k - 1].v)) && (tk[k + 1]?.t === 'id' || is(k + 1, '>'))) tagSeen ??= k;
    }
    if (tk[k].t !== 'id' || is(k - 1, '#')) continue;
    const word = tk[k].v;
    if (is(k - 1, '.') && !is(k - 2, '.')) { // a property; after `...` it is not
      if (LOADERS.get(word)?.includes(tk[k - 2]?.v) && opens(k + 1) !== -1) load(opens(k + 1), tk[k].line);
      else if (word === 'createRequire' && is(k + 1, '(')) createRequire(k, k - 2);
      else if (is(k + 1, '(') && ((/^glob(?:Eager)?$/.test(word) && is(k - 2, 'meta')) || (word === 'context' && is(k - 2, 'require')))) {
        const path = tk[k + 2]?.t === 'str' ? tk[k + 2].v : '';
        add(null, tk[k].line, false, false, word === 'context' ? `${path}/` : path.split('*')[0].replace(/[^/]*$/, ''));
      }
      continue;
    }
    if (word === 'createRequire' && is(k + 1, '(')) createRequire(k, k);
    else if (renamed.has(word) && is(k + 1, '(')) {
      const to = argument(k + 1);
      if (/^\.{1,2}\//.test(to ?? '')) add(renamed.get(word) ? to : null, tk[k].line, false, false, null, true);
    } else if (word === 'require' || (word === 'import' && is(k + 1, '('))) {
      const open = opens(k + 1);
      if (open === -1) { if (nameGiven(k) && !is(k + 1, '.')) renamed.set(nameGiven(k), true); continue; }
      // `require(x) {` and `import(x) {` are method declarations, not calls.
      if (is(k + 3, ')') && is(k + 4, '{')) continue;
      load(open, tk[k].line);
    } else if (word === 'import') {
      if (tk[k + 1]?.t === 'str') { add(tk[k + 1].v, tk[k].line, false, true); continue; }
      if (is(k + 1, '.')) continue;
      const src = fromClause(k + 1);
      if (src === false) add(null, tk[k].line);
      else if (src) add(src.v, src.line, is(k + 1, 'type') && !is(k + 2, 'from') && !is(k + 2, ','), true);
    } else if (word === 'export') {
      const typeOnly = is(k + 1, 'type');
      const clause = typeOnly ? k + 2 : k + 1;
      if (!is(clause, '{') && !is(clause, '*')) continue;
      const src = fromClause(clause);
      if (src === false) add(null, tk[k].line);
      else if (src) add(src.v, src.line, typeOnly, true);
    }
  }
  // After a tag, or a slash that may divide, a quote may have hidden code from the scanner. So may that slash.
  const doubt = Math.min(tagSeen ?? Infinity, unsure.first);
  for (const h of hidden) if (h.at >= doubt || h.either) found.push({ specifier: null, line: h.line, typeOnly: false, unproven: true });
  if (found.length > MAX_RECORDS) return { error: `more than ${MAX_RECORDS} imports` };
  return { imports: found };
}

const DEPENDENCY_GROUPS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The first line of each JSON string that is followed by `:`, so that evidence is one lookup. */
function keyLines(lines) {
  const at = new Map();
  lines.forEach((l, n) => {
    for (const m of l.matchAll(/"((?:[^"\\]|\\.){0,300})"[ \t]*:/g)) {
      const list = at.get(m[1]);
      if (!list) at.set(m[1], [n + 1]);
      else if (list.length < 8) list.push(n + 1);
    }
  });
  /** The first line of `key` at or after the first line of `after`. */
  return (key, after = null) => {
    const from = after === null ? 0 : (at.get(after)?.[0] ?? 0);
    const list = at.get(JSON.stringify(key).slice(1, -1)) ?? [];
    return list.find((n) => n >= from) ?? list[0] ?? 1;
  };
}

/** JSON with comments and trailing commas, as a tsconfig may have. What never closes runs to the end, once. */
const plainJson = (text) => text
  .replace(/"(?:[^"\\]|\\[^])*"?|\/\/[^\n]*|\/\*(?:[^]*?\*\/|[^]*$)/g, (m) => (m[0] === '"' ? m : ' '))
  .replace(/"(?:[^"\\]|\\[^])*"?|,(?=\s*[}\]])/g, (m) => (m[0] === '"' ? m : ''));

/** `baseUrl`, `paths` and `extends` of a tsconfig or jsconfig. */
function compilerPaths(doc) {
  const o = isObject(doc.compilerOptions) ? doc.compilerOptions : {};
  const strings = (v) => (Array.isArray(v) ? v : [v]).filter((x) => typeof x === 'string' && x.length <= 300).slice(0, 20);
  return {
    baseUrl: typeof o.baseUrl === 'string' ? o.baseUrl : null,
    paths: isObject(o.paths) ? Object.entries(o.paths).slice(0, 500).map(([k, v]) => [k, strings(v)]) : null,
    extends: strings(doc.extends),
    alone: doc.extends === undefined && doc.references === undefined,
  };
}

/** A dependency on a package of the same tree: its folder (`file:../x`) or its name (`workspace:@o/x@*`). */
function inTree(range, name) {
  const [, folder] = /^(?:file|link|portal):(.{1,300})$/.exec(range) ?? [];
  const [, as] = /^workspace:(@?[^@\s]{1,214})@/.exec(range) ?? [];
  return { ...(folder ? { folder } : {}), ...(as ? { as } : /^workspace:/.test(range) ? { as: name } : {}) };
}

export function jsonManifest(text, rel) {
  const config = /(?:^|\/)[jt]sconfig[^/]*$/.test(rel);
  let doc;
  try { doc = JSON.parse(config ? plainJson(text) : text); } catch { return { error: 'not valid JSON' }; }
  if (!isObject(doc)) return { error: 'not a JSON object' };
  if (config) return { dependencies: [], entries: [], runs: [], config: compilerPaths(doc) };
  const lineOf = keyLines(text.split('\n'));
  const dependencies = [];
  const entries = [];
  const runs = []; // the words of a script that look like a path
  const full = () => dependencies.length + entries.length + runs.length > MAX_RECORDS;
  if (rel.endsWith('.claude-plugin/plugin.json')) {
    for (const d of Array.isArray(doc.dependencies) ? doc.dependencies : []) {
      const name = typeof d === 'string' ? d : d?.name;
      if (typeof name === 'string' && !full()) dependencies.push({ name, group: 'dependencies', line: lineOf('dependencies') });
    }
  } else {
    for (const group of DEPENDENCY_GROUPS) {
      for (const name of Object.keys(isObject(doc[group]) ? doc[group] : {})) {
        if (!full()) dependencies.push({ name, group, line: lineOf(name, group), ...inTree(doc[group][name], name) });
      }
    }
    const visit = (value, key, depth) => {
      if (full()) return;
      if (typeof value === 'string') { if (!value.includes('*')) entries.push({ target: value, line: lineOf(key) }); }
      else if (depth < 8 && value && typeof value === 'object') for (const [k, v] of Object.entries(value)) visit(v, Array.isArray(value) ? key : k, depth + 1);
    };
    for (const [name, script] of Object.entries(isObject(doc.scripts) ? doc.scripts : {})) {
      for (const word of typeof script === 'string' ? script.split(/[\s'"=;&|()]+/) : []) if (/[./]/.test(word) && word.length <= 500 && !full()) runs.push({ target: word, line: lineOf(name, 'scripts') });
    }
    for (const key of ['main', 'module', 'types', 'browser', 'bin', 'exports']) if (doc[key] !== undefined) visit(doc[key], key, 0);
  }
  // What `import 'name'` may load: the root export, under any condition, else `main`.
  const top = isObject(doc.exports) && doc.exports['.'] !== undefined ? doc.exports['.'] : doc.exports;
  const targets = (v, depth = 0) => {
    if (typeof v === 'string') return [v];
    return depth < 4 && isObject(v) ? Object.entries(v).flatMap(([k, x]) => (!k.startsWith('.') && k !== 'types' ? targets(x, depth + 1) : [])) : [];
  };
  const main = targets(top);
  // What `require('./folder')` loads, which knows nothing of `exports`.
  const folderMain = typeof doc.main === 'string' ? doc.main : null;
  if (!main.length && folderMain !== null) main.push(folderMain);
  // With an `exports` field a package has no other subpath than those it lists.
  const subpaths = doc.exports === undefined || doc.exports === null ? null
    : Object.entries(isObject(doc.exports) ? doc.exports : {}).filter(([k]) => k.startsWith('./') && !k.includes('*')).slice(0, MAX_RECORDS).map(([k, v]) => [k.slice(2), targets(v).slice(0, 20)]);
  const internal = Object.entries(isObject(doc.imports) ? doc.imports : {}).filter(([k]) => k.startsWith('#')).slice(0, 500).map(([k, v]) => [k, targets(v).filter((t) => t.startsWith('./')).slice(0, 20)]);
  const manifest = rel.endsWith('.claude-plugin/plugin.json') ? {} : { name: typeof doc.name === 'string' && doc.name.length <= 214 ? doc.name : null, main: main.slice(0, 20), folderMain, subpaths, internal };
  return full() ? { error: `more than ${MAX_RECORDS} entries` } : { dependencies, entries, runs, ...manifest };
}

// A fence may open on a list line or inside a quote.
const FENCE = /^[ \t]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+|>[ \t]*)*(`{3,}|~{3,})/;
/** The fence mark a line starts with and what follows it, or null. The rest is cut, not matched: a `$` made it quadratic. */
const fenceOf = (line) => { const m = FENCE.exec(line); return m && { mark: m[1], rest: line.slice(m[0].length) }; };
/** A path is not longer than this, and a heading is not read further. */
const MAX_TARGET = 1000;
const MAX_HEADING = 4000;

/**
 * The part of a line outside HTML comments, and whether a comment is still open after it. A comment
 * mark inside backticks is text.
 */
export function outsideComments(line, open) {
  const masked = line.replace(/`[^`]*`/g, (m) => ' '.repeat(m.length));
  let text = '';
  let at = 0;
  let inside = open;
  while (at < line.length) {
    const mark = (inside ? line : masked).indexOf(inside ? '-->' : '<!--', at);
    if (mark === -1) { if (!inside) text += line.slice(at); break; }
    if (!inside) text += line.slice(at, mark);
    at = mark + (inside ? 3 : 4);
    inside = !inside;
  }
  return { text, open: inside };
}

/**
 * Headings with the line range each opens, and every path the text points at. Front matter, HTML
 * comments and fenced code are skipped; where one is left open, what follows is dropped.
 */
export function markdown(text, rel, check) {
  const headings = [];
  const links = [];
  let fence = null;
  let comment = false;
  const lines = text.split('\n');
  const front = /^---[ \t\r]*$/.test(lines[0]) ? lines.findIndex((l, i) => i > 0 && /^(?:---|\.\.\.)[ \t\r]*$/.test(l)) : -1;
  for (let n = front + 1; n < lines.length; n += 1) {
    if (n % 256 === 0) check?.();
    if (fence !== null) {
      const end = fenceOf(lines[n]);
      if (end && end.mark[0] === fence[0] && end.mark.length >= fence.length && !end.rest.trim()) fence = null;
      continue;
    }
    const seen = outsideComments(lines[n].replace(/\r$/, ''), comment);
    comment = seen.open;
    const line = seen.text;
    const open = fenceOf(line);
    if (open && !(open.mark[0] === '`' && open.rest.includes('`'))) { fence = open.mark; continue; }
    const h = /^ {0,3}(#{1,6})[ \t]+/.exec(line);
    if (h) {
      const title = line.slice(h[0].length, h[0].length + MAX_HEADING).trim().replace(/(?<=[ \t])#{1,100}$/, '').trim();
      // Redacted on the whole title: cutting first could leave half a key that no pattern knows.
      const safe = redact(title);
      if (title) headings.push({ level: h[1].length, name: safe.text.slice(0, 200), line: n + 1, endLine: lines.length, ...(safe.redacted ? { redacted: true } : {}) });
    }
    for (const m of line.matchAll(/\]\(\s*<?([^()<>\s]{1,300})/g)) links.push({ target: m[1], line: n + 1, how: 'link' });
    for (const m of line.matchAll(/`([^`\s]{1,300})`/g)) links.push({ target: m[1], line: n + 1, how: 'code' });
    if (links.length + headings.length > MAX_RECORDS) return { error: `more than ${MAX_RECORDS} headings and links` };
  }
  for (let k = 0; k < headings.length; k += 1) {
    const next = headings.slice(k + 1).find((h) => h.level <= headings[k].level);
    if (next) headings[k].endLine = next.line - 1;
  }
  return { headings, links };
}

export function yaml(text, rel, check) {
  const links = [];
  const lines = text.split('\n');
  for (let n = 0; n < lines.length; n += 1) {
    if (n % 256 === 0) check?.();
    const line = lines[n];
    if (/^\s*#/.test(line)) continue;
    const hash = line.search(/[ \t]#/);
    for (const m of (hash === -1 ? line : line.slice(0, hash)).matchAll(/[A-Za-z0-9_.@/-]+/g)) {
      if (m[0].length > MAX_TARGET) continue;
      if (m[0].includes('/') || /\.[A-Za-z0-9]{1,8}$/.test(m[0])) links.push({ target: m[0], line: n + 1 });
    }
    if (links.length > MAX_RECORDS) return { error: `more than ${MAX_RECORDS} paths` };
  }
  return { links };
}
