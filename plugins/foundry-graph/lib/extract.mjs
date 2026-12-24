/**
 * The tier that needs no library. Each extractor states what it cannot see, and `build` and
 * `status` print that statement: a graph that silently misses edges is worse than none.
 * An extractor returns raw records; resolving them against the file set happens in build.mjs.
 */
import { tokenize } from './lex.mjs';

export const EXTRACTORS = Object.freeze([
  {
    id: 'fs', version: '1', tier: 1, handles: () => true,
    blind: 'anything inside a file',
  },
  {
    id: 'js-imports', version: '1', tier: 1, handles: (rel) => /\.(?:[cm]?js|jsx|[cm]?ts|tsx)$/i.test(rel),
    blind: 'computed specifiers; path aliases (tsconfig paths, bundler aliases); bundler resolution; generated code; require through another name; symbols and calls',
  },
  {
    id: 'json-manifest', version: '1', tier: 1, handles: (rel) => /(?:^|\/)package\.json$|(?:^|\/)\.claude-plugin\/plugin\.json$/.test(rel),
    blind: 'manifests of other ecosystems; export patterns with a wildcard',
  },
  {
    id: 'markdown', version: '1', tier: 1, handles: (rel) => /\.(?:md|mdx|markdown)$/i.test(rel),
    blind: 'meaning; links a site generator builds; underlined (setext) headings; imports inside MDX',
  },
  {
    id: 'yaml', version: '1', tier: 1, handles: (rel) => /\.ya?ml$/i.test(rel),
    blind: 'values assembled at run time; anything that is not the path of an existing file',
  },
]);

const MAX_RECORDS = 5000;

export function jsImports(text, rel) {
  const lexed = tokenize(text, { jsx: /\.(?:jsx|tsx|js)$/i.test(rel) });
  if (lexed.error) return { error: lexed.error };
  const tk = lexed.tokens;
  const found = [];
  const is = (k, v) => tk[k] !== undefined && tk[k].t !== 'str' && tk[k].v === v;
  const add = (specifier, line, typeOnly = false) => found.push({ specifier, line, typeOnly });

  /** The `from 'x'` that ends an import or export clause starting at `k`, without crossing a statement. */
  const fromClause = (k) => {
    let depth = 0;
    for (let j = k; j < tk.length && j < k + 2000; j += 1) {
      if (is(j, '{')) depth += 1;
      else if (is(j, '}')) depth -= 1;
      else if (is(j, 'from') && depth === 0 && tk[j + 1]?.t === 'str') return tk[j + 1];
      else if (is(j, ';') || is(j, '=') || is(j, '(') || (depth === 0 && (is(j, 'import') || is(j, 'export')))) return null;
    }
    return null;
  };

  for (let k = 0; k < tk.length && found.length <= MAX_RECORDS; k += 1) {
    if (tk[k].t !== 'id' || is(k - 1, '.')) continue;
    const word = tk[k].v;
    if (word === 'require' || (word === 'import' && is(k + 1, '('))) {
      if (!is(k + 1, '(')) continue;
      const arg = tk[k + 2];
      // `require(x) {` and `import(x) {` are method declarations, not calls.
      if (is(k + 3, ')') && is(k + 4, '{')) continue;
      if (arg?.t === 'str' && (is(k + 3, ')') || is(k + 3, ','))) add(arg.v, tk[k].line);
      else if (!is(k + 2, ')')) add(null, tk[k].line);
    } else if (word === 'import') {
      if (tk[k + 1]?.t === 'str') { add(tk[k + 1].v, tk[k].line); continue; }
      if (is(k + 1, '.')) continue;
      const src = fromClause(k + 1);
      if (src) add(src.v, src.line, is(k + 1, 'type') && !is(k + 2, 'from') && !is(k + 2, ','));
    } else if (word === 'export') {
      const typeOnly = is(k + 1, 'type');
      const at = typeOnly ? k + 2 : k + 1;
      if (!is(at, '{') && !is(at, '*')) continue;
      const src = fromClause(at);
      if (src) add(src.v, src.line, typeOnly);
    }
  }
  return found.length > MAX_RECORDS ? { error: `more than ${MAX_RECORDS} imports` } : { imports: found };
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

export function jsonManifest(text, rel) {
  let doc;
  try { doc = JSON.parse(text); } catch { return { error: 'not valid JSON' }; }
  if (!isObject(doc)) return { error: 'not a JSON object' };
  const lineOf = keyLines(text.split('\n'));
  const dependencies = [];
  const entries = [];
  const full = () => dependencies.length + entries.length > MAX_RECORDS;
  if (rel.endsWith('.claude-plugin/plugin.json')) {
    for (const d of Array.isArray(doc.dependencies) ? doc.dependencies : []) {
      const name = typeof d === 'string' ? d : d?.name;
      if (typeof name === 'string' && !full()) dependencies.push({ name, group: 'dependencies', line: lineOf('dependencies') });
    }
  } else {
    for (const group of DEPENDENCY_GROUPS) {
      for (const name of Object.keys(isObject(doc[group]) ? doc[group] : {})) {
        if (!full()) dependencies.push({ name, group, line: lineOf(name, group) });
      }
    }
    const visit = (value, key, depth) => {
      if (full()) return;
      if (typeof value === 'string') { if (!value.includes('*')) entries.push({ target: value, line: lineOf(key) }); }
      else if (depth < 8 && value && typeof value === 'object') for (const [k, v] of Object.entries(value)) visit(v, Array.isArray(value) ? key : k, depth + 1);
    };
    for (const key of ['main', 'module', 'types', 'browser', 'bin', 'exports']) if (doc[key] !== undefined) visit(doc[key], key, 0);
  }
  return full() ? { error: `more than ${MAX_RECORDS} entries` } : { dependencies, entries };
}

/** Headings with the line range each opens, and every path the text points at. Fenced code is skipped. */
export function markdown(text) {
  const headings = [];
  const links = [];
  let fence = null;
  const lines = text.split('\n');
  for (let n = 0; n < lines.length; n += 1) {
    const line = lines[n];
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark) {
      if (fence === null) fence = mark;
      else if (mark[0] === fence[0] && mark.length >= fence.length) fence = null;
      continue;
    }
    if (fence !== null || line.length > 4000) continue;
    const h = /^ {0,3}(#{1,6})[ \t]+(.*)$/.exec(line);
    if (h) {
      const title = h[2].trim().replace(/[ \t]#+$/, '').trim();
      if (title) headings.push({ level: h[1].length, name: title.slice(0, 200), line: n + 1, endLine: lines.length });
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

export function yaml(text) {
  const links = [];
  const lines = text.split('\n');
  for (let n = 0; n < lines.length; n += 1) {
    const line = lines[n];
    if (line.length > 4000 || /^\s*#/.test(line)) continue;
    const hash = line.search(/[ \t]#/);
    for (const m of (hash === -1 ? line : line.slice(0, hash)).matchAll(/[A-Za-z0-9_.@/-]+/g)) {
      if (m[0].includes('/') || /\.[A-Za-z0-9]{1,8}$/.test(m[0])) links.push({ target: m[0], line: n + 1 });
    }
    if (links.length > MAX_RECORDS) return { error: `more than ${MAX_RECORDS} paths` };
  }
  return { links };
}
