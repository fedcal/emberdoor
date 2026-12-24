/**
 * Builds the graph from the tree. The result depends on the files and the scope settings only: no
 * time, no absolute path, no user name, no file content. Every list is sorted by code unit, so the
 * same tree gives the same bytes on every system. An import that cannot be proven gets no edge: it
 * goes to `build.unresolved`, where every answer counts it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { builtinModules } from 'node:module';
import { scan, treeDigest, CouldNotMeasure, deadline } from './scope.mjs';
import { EXTRACTORS, jsImports, jsonManifest, markdown, yaml } from './extract.mjs';
import { matchesAny } from './glob.mjs';
import { redact } from './redact.mjs';

const ROOT_ID = 'root';
export const GRAPH_REL = '.foundry/graph/graph.json';
export const MAX_GRAPH_BYTES = 64 * 1024 * 1024;
/** Records held while the tree is read; past this the build stops before memory does. */
export const MAX_TOTAL_RECORDS = 200_000;

const RUN = { 'js-imports': jsImports, 'json-manifest': jsonManifest, markdown, yaml };
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const BUILTINS = new Set(builtinModules);

/** `%`, `#` and `~` separate the parts of an id, so inside a part they are written as codes. */
const part = (s) => s.normalize('NFC').replace(/[%#~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
export const fileId = (rel) => `file:${ROOT_ID}/${part(rel)}`;

/** Names are free text; a graph string never looks like an absolute path. */
const safeName = (name) => {
  // eslint-disable-next-line no-control-regex
  const clean = String(name).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ');
  return /^(?:\/|~|[A-Za-z]:|\\)/.test(clean) ? `'${clean}` : clean;
};

/** A copy that does not keep the text of the whole file alive, as a slice of it would. */
const own = (value) => {
  if (typeof value === 'string') return Buffer.from(value, 'utf8').toString('utf8');
  if (Array.isArray(value)) return value.map(own);
  return value !== null && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, own(v)])) : value;
};

const JS_FIRST = ['.js', '.mjs', '.cjs', '.jsx', '.json', '.ts', '.tsx', '.mts', '.cts', '.d.ts'];
const TS_FIRST = ['.ts', '.tsx', '.d.ts', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.json'];
const PACKAGE = /^((?:@[A-Za-z0-9._-]+\/)?[A-Za-z0-9_][A-Za-z0-9._-]*)(?:\/(.*))?$/;

/** Root-relative POSIX path of `target` seen from `dir`, or null when it leaves the root. */
function join(dir, target) {
  const joined = path.posix.normalize(dir === '.' ? target : `${dir}/${target}`);
  return joined === '..' || joined.startsWith('../') || joined.startsWith('/') ? null : joined.replace(/\/$/, '');
}

/** The file a path names, tried in the order the importer's language resolves it. */
function pick(from, base, files) {
  const order = /\.(?:[cm]?ts|tsx)$/i.test(from) ? TS_FIRST : JS_FIRST;
  const at = base === '.' ? '' : `${base}/`;
  const tries = [base, ...order.map((e) => base + e), ...order.map((e) => `${at}index${e}`)];
  const swapped = /\.([cm]?)js(x?)$/.exec(base); // TypeScript writes `./x.js` for `x.ts`
  if (swapped) tries.push(base.replace(/\.[cm]?jsx?$/, `.${swapped[1]}ts`), base.replace(/\.[cm]?jsx?$/, '.tsx'));
  return tries.find((t) => files.has(t)) ?? null;
}

/** The entry of a package of this tree, or one of its files; null when it is not one certain file. */
function inPackage(from, pkg, sub, files) {
  if (sub) {
    const base = join(pkg.dir, sub);
    return base === null ? null : pick(from, base, files);
  }
  const hits = new Set(pkg.main.map((target) => join(pkg.dir, target)).filter((t) => t !== null).map((t) => pick(from, t, files)).filter(Boolean));
  if (hits.size === 1) return [...hits][0];
  return pkg.main.length ? null : pick(from, pkg.dir, files);
}

/**
 * `known` holds what the manifests of the tree say: `local`, packages by name, and `declared`, the
 * names some manifest depends on.
 */
export function resolveSpecifier(from, specifier, files, known = { local: new Map(), declared: new Set() }) {
  if (specifier === null) return { reason: 'computed' };
  if (specifier === '') return { reason: 'invalid' };
  if (specifier === '.' || specifier === '..' || specifier.startsWith('./') || specifier.startsWith('../')) {
    const base = join(path.posix.dirname(from), specifier.replace(/[?#].*$/, ''));
    if (base === null) return { reason: 'outside-root' };
    const hit = pick(from, base, files);
    return hit ? { file: hit } : { reason: 'missing', base };
  }
  if (specifier.startsWith('/') || specifier.startsWith('#') || specifier.startsWith('@/') || specifier.startsWith('~')) return { reason: 'alias' };
  if (/^node:[a-z_/]+$/.test(specifier)) return { package: specifier };
  if (/^[A-Za-z][A-Za-z0-9+.-]+:/.test(specifier)) return { reason: 'url' };
  const m = PACKAGE.exec(specifier);
  if (!m || m[1].length > 214) return { reason: 'invalid' };
  const [, name, sub] = m;
  if (BUILTINS.has(name)) return { package: name };
  const local = known.local.get(name);
  if (local) {
    const hit = local.length === 1 && local[0].member ? inPackage(from, local[0], sub, files) : null;
    return hit ? { file: hit } : { reason: 'workspace' };
  }
  return known.declared.has(name) ? { package: name } : { reason: 'undeclared' };
}

/** Packages of the tree by name, whether a workspace lists them, and every declared dependency. */
function manifests(records) {
  const found = records.filter((r) => r.extractor === 'json-manifest' && !r.path.endsWith('.claude-plugin/plugin.json'));
  const members = found.flatMap((r) => (r.workspaces ?? []).map((glob) => ({ dir: path.posix.dirname(r.path), glob })));
  const local = new Map();
  for (const r of found) {
    if (!r.name) continue;
    const dir = path.posix.dirname(r.path);
    const member = members.some((w) => {
      const rel = w.dir === '.' ? dir : dir.startsWith(`${w.dir}/`) ? dir.slice(w.dir.length + 1) : null;
      return rel !== null && matchesAny([w.glob.replace(/^\.\//, '').replace(/\/$/, '')], rel);
    });
    local.set(r.name, [...(local.get(r.name) ?? []), { dir, member, main: r.main ?? [] }]);
  }
  return { local, declared: new Set(found.flatMap((r) => (r.dependencies ?? []).map((d) => d.name))) };
}

/** A path written in a document or a workflow: an existing file, root-relative or relative to it. */
function resolveLink(from, target, files) {
  let t = target.replace(/[#?].*$/, '').replace(/:\d+(?:-\d+)?$/, '');
  try { t = decodeURIComponent(t); } catch { /* not percent-encoded */ }
  if (!t || /^[A-Za-z][A-Za-z0-9+.-]+:/.test(t) || t.startsWith('/') || t.startsWith('~')) return null;
  return [join(path.posix.dirname(from), t), join('.', t)].find((p) => p !== null && p !== from && files.has(p)) ?? null;
}

const compareEdges = (a, b) => cmp(a.from, b.from) || cmp(a.kind, b.kind) || cmp(a.to, b.to)
  || cmp(a.evidence.path, b.evidence.path) || a.evidence.line - b.evidence.line || cmp(a.extractor, b.extractor) || cmp(a.group ?? '', b.group ?? '');

export function build(root, settings, { maxRecords = MAX_TOTAL_RECORDS } = {}) {
  const records = [];
  const read = [];
  const errors = [];
  const counts = Object.fromEntries(EXTRACTORS.map((x) => [x.id, 0]));
  const check = deadline(settings.deadlineSeconds);
  let binary = 0;
  let held = 0;
  const hold = (n) => {
    held += n;
    if (held > maxRecords) throw new CouldNotMeasure(`more than ${maxRecords} names and references; set graph.exclude`);
  };

  const { skipped, shown, ignoreRules } = scan(root, settings, (f) => {
    read.push({ path: f.rel, sha256: f.sha256, bytes: f.bytes, binary: f.binary });
    counts.fs += 1;
    hold(1);
    if (f.binary) binary += 1;
    for (const x of EXTRACTORS) {
      if (x.id === 'fs' || !x.handles(f.rel)) continue;
      let result;
      if (f.binary) result = { error: 'read as binary (UTF-16 looks like this)' };
      else try { result = RUN[x.id](f.text, f.rel); } catch { result = { error: 'the extractor failed' }; }
      if (result.error) { errors.push({ path: f.rel, extractor: x.id, reason: result.error }); continue; }
      counts[x.id] += 1;
      hold(Object.values(result).reduce((n, v) => n + (Array.isArray(v) ? v.length : 0), 0));
      records.push({ path: f.rel, extractor: x.id, ...own(result) });
    }
  });
  if (!read.length) throw new CouldNotMeasure('no file is in scope: nothing to build, and no graph was written');

  const files = new Set(read.map((f) => f.path));
  const known = manifests(records);
  const nodes = new Map();
  const edges = new Map();
  const unresolved = [];
  let redacted = 0;

  /** Directories and packages are met many times; a file or a heading must be new. */
  const node = (n) => {
    const there = nodes.get(n.id);
    if (there && (n.kind === 'file' || n.kind === 'heading' || there.path !== n.path)) {
      throw new CouldNotMeasure(`two things would get the id ${n.id}`);
    }
    if (!there) nodes.set(n.id, n);
    return n.id;
  };
  const edge = (from, to, kind, basis, evidencePath, line, extractor, extra = {}) => {
    const key = `${from}\0${to}\0${kind}\0${extractor}\0${line}\0${extra.group ?? ''}`;
    // Type-only when every import of that target on that line is.
    const typeOnly = extra.typeOnly && (edges.get(key)?.typeOnly ?? !edges.has(key));
    const { typeOnly: _ignored, ...rest } = extra;
    edges.set(key, { from, to, kind, basis, evidence: { path: evidencePath, line }, extractor, ...rest, ...(typeOnly ? { typeOnly: true } : {}) });
  };

  for (const f of read) {
    check();
    node({ id: fileId(f.path), kind: 'file', path: f.path, name: safeName(path.posix.basename(f.path)), bytes: f.bytes, sha256: f.sha256, ...(f.binary ? { binary: true } : {}) });
    let child = f.path;
    let childId = fileId(f.path);
    while (child.includes('/')) {
      const dir = path.posix.dirname(child);
      const id = node({ id: `directory:${ROOT_ID}/${part(dir)}`, kind: 'directory', path: dir, name: safeName(path.posix.basename(dir)) });
      edge(id, childId, 'contains', 'matched', child, 0, 'fs');
      child = dir;
      childId = id;
    }
  }

  /** null, and counted, when the name has the shape of a credential. */
  const pkg = (ecosystem, name) => {
    if (redact(name).redacted) { redacted += 1; return null; }
    return node({ id: `package:${ROOT_ID}/${ecosystem}/${part(name)}`, kind: 'package', name: safeName(name) });
  };

  for (const r of records) {
    check();
    const from = fileId(r.path);
    for (const i of r.imports ?? []) {
      const to = i.unproven ? { reason: 'unproven' } : resolveSpecifier(r.path, i.specifier, files, known);
      const extra = i.typeOnly ? { typeOnly: true } : {};
      if (to.file !== undefined) edge(from, fileId(to.file), 'imports', 'matched', r.path, i.line, r.extractor, extra);
      else if (to.package !== undefined) {
        const id = pkg('npm', to.package);
        if (id) edge(from, id, 'imports', 'matched', r.path, i.line, r.extractor, extra);
      } else {
        const reason = to.reason === 'missing' && fs.existsSync(path.join(root, to.base)) ? 'excluded' : to.reason;
        unresolved.push({ path: r.path, line: i.line, reason });
      }
    }
    const ecosystem = r.path.endsWith('.claude-plugin/plugin.json') ? 'claude-plugin' : 'npm';
    for (const d of r.dependencies ?? []) {
      const id = d.name.length <= 214 && PACKAGE.test(d.name) ? pkg(ecosystem, d.name) : null;
      if (id) edge(from, id, 'depends-on', 'declared', r.path, d.line, r.extractor, { group: d.group });
    }
    for (const e of r.entries ?? []) {
      const to = join(path.posix.dirname(r.path), e.target);
      if (to !== null && files.has(to)) edge(from, fileId(to), 'exports', 'declared', r.path, e.line, r.extractor);
    }
    const seen = new Map();
    for (const h of r.headings ?? []) {
      const name = safeName(h.name);
      const key = name.normalize('NFC');
      const times = (seen.get(key) ?? 0) + 1;
      seen.set(key, times);
      if (h.redacted) redacted += 1;
      const id = node({ id: `heading:${ROOT_ID}/${part(r.path)}#${part(name)}${times > 1 ? `~${times}` : ''}`, kind: 'heading', path: r.path, name, line: h.line, endLine: h.endLine });
      edge(from, id, 'contains', 'matched', r.path, h.line, r.extractor);
    }
    for (const l of r.links ?? []) {
      const to = resolveLink(r.path, l.target, files);
      if (to !== null) edge(from, fileId(to), 'references', 'matched', r.path, l.line, r.extractor);
    }
  }

  return {
    shown,
    errors,
    graph: {
      schema: 'graph.v1',
      producedBy: 'foundry-graph',
      roots: [{ id: ROOT_ID, label: '.' }],
      build: {
        complete: errors.length === 0,
        ignoreRules,
        digest: treeDigest(read),
        extractors: EXTRACTORS.map((x) => ({ id: x.id, version: x.version, tier: x.tier, files: counts[x.id], blind: x.blind })),
        skipped: Object.entries(skipped).map(([reason, count]) => ({ reason, count })),
        binary,
        extractorErrors: errors.length,
        errors: errors.sort((a, b) => cmp(a.path, b.path) || cmp(a.extractor, b.extractor)),
        unresolved: unresolved.sort((a, b) => cmp(a.path, b.path) || a.line - b.line || cmp(a.reason, b.reason)),
        redacted,
      },
      nodes: [...nodes.values()].sort((a, b) => cmp(a.id, b.id)),
      edges: [...edges.values()].sort(compareEdges),
      groups: [],
    },
  };
}

/** One node and one edge per line: a graph has to be readable in a diff. */
export function serialise(graph) {
  const list = (items) => (items.length ? `[\n${items.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]` : '[]');
  const { nodes, edges, ...rest } = graph;
  const head = Object.entries(rest).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  return `{\n${head.join(',\n')},\n  "nodes": ${list(nodes)},\n  "edges": ${list(edges)}\n}\n`;
}
