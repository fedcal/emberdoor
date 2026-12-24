/**
 * Builds the graph from the tree. The result depends on the files and the scope settings only: no
 * time, no absolute path, no user name, no file content. Every list is sorted by code unit, so the
 * same tree gives the same bytes on every system.
 */
import fs from 'node:fs';
import path from 'node:path';
import { scan, treeDigest, CouldNotMeasure, deadline } from './scope.mjs';
import { EXTRACTORS, jsImports, jsonManifest, markdown, yaml } from './extract.mjs';

const ROOT_ID = 'root';
export const GRAPH_REL = '.foundry/graph/graph.json';
export const MAX_GRAPH_BYTES = 64 * 1024 * 1024;

const RUN = { 'js-imports': jsImports, 'json-manifest': jsonManifest, markdown, yaml };
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const fileId = (rel) => `file:${ROOT_ID}/${rel}`;
/** Heading and package names are free text; a graph string never looks like an absolute path. */
const safeName = (name) => {
  // eslint-disable-next-line no-control-regex
  const clean = String(name).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ');
  return /^(?:\/|~|[A-Za-z]:|\\)/.test(clean) ? `'${clean}` : clean;
};

const RESOLVE_EXT = ['.ts', '.tsx', '.d.ts', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.json'];
const PACKAGE = /^((?:@[A-Za-z0-9._-]+\/)?[A-Za-z0-9_][A-Za-z0-9._-]*)(?:\/.*)?$/;

/** Root-relative POSIX path of `target` seen from `dir`, or null when it leaves the root. */
function join(dir, target) {
  const joined = path.posix.normalize(dir === '.' ? target : `${dir}/${target}`);
  return joined === '..' || joined.startsWith('../') || joined.startsWith('/') ? null : joined.replace(/\/$/, '');
}

export function resolveSpecifier(from, specifier, files) {
  if (specifier === null) return { reason: 'computed' };
  if (specifier === '') return { reason: 'invalid' };
  if (specifier === '.' || specifier === '..' || specifier.startsWith('./') || specifier.startsWith('../')) {
    const base = join(path.posix.dirname(from), specifier.replace(/[?#].*$/, ''));
    if (base === null) return { reason: 'outside-root' };
    const at = base === '.' ? '' : `${base}/`;
    const tries = [base, ...RESOLVE_EXT.map((e) => base + e), ...RESOLVE_EXT.map((e) => `${at}index${e}`)];
    const swapped = /\.([cm]?)js(x?)$/.exec(base); // TypeScript writes `./x.js` for `x.ts`
    if (swapped) tries.push(base.replace(/\.[cm]?jsx?$/, `.${swapped[1]}ts`), base.replace(/\.[cm]?jsx?$/, '.tsx'));
    const hit = tries.find((t) => files.has(t));
    return hit ? { file: hit } : { reason: 'missing', base };
  }
  if (specifier.startsWith('/') || specifier.startsWith('#') || specifier.startsWith('@/') || specifier.startsWith('~')) return { reason: 'alias' };
  if (/^node:[a-z_/]+$/.test(specifier)) return { package: specifier };
  if (/^[A-Za-z][A-Za-z0-9+.-]+:/.test(specifier)) return { reason: 'url' };
  const m = PACKAGE.exec(specifier);
  return m && m[1].length <= 214 ? { package: m[1] } : { reason: 'invalid' };
}

/** A path written in a document or a workflow: an existing file, root-relative or relative to it. */
function resolveLink(from, target, files) {
  let t = target.replace(/[#?].*$/, '').replace(/:\d+(?:-\d+)?$/, '');
  try { t = decodeURIComponent(t); } catch { /* not percent-encoded */ }
  if (!t || /^[A-Za-z][A-Za-z0-9+.-]+:/.test(t) || t.startsWith('/') || t.startsWith('~')) return null;
  return [join(path.posix.dirname(from), t), join('.', t)].find((p) => p !== null && p !== from && files.has(p)) ?? null;
}

export function build(root, settings) {
  const records = [];
  const read = [];
  const errors = [];
  const counts = Object.fromEntries(EXTRACTORS.map((x) => [x.id, 0]));
  const check = deadline(settings.deadlineSeconds);
  let binary = 0;

  const { skipped, shown, ignoreRules } = scan(root, settings, (f) => {
    read.push({ path: f.rel, sha256: f.sha256, bytes: f.bytes, binary: f.binary });
    counts.fs += 1;
    if (f.binary) { binary += 1; return; }
    for (const x of EXTRACTORS) {
      if (x.id === 'fs' || !x.handles(f.rel)) continue;
      let result;
      try { result = RUN[x.id](f.text, f.rel); } catch { result = { error: 'the extractor failed' }; }
      if (result.error) { errors.push({ path: f.rel, extractor: x.id, reason: result.error }); continue; }
      counts[x.id] += 1;
      records.push({ path: f.rel, extractor: x.id, ...result });
    }
  });
  if (!read.length) throw new CouldNotMeasure('no file is in scope: nothing to build, and no graph was written');

  const files = new Set(read.map((f) => f.path));
  const nodes = new Map();
  const edges = new Map();
  const unresolved = [];
  const node = (n) => { if (!nodes.has(n.id)) nodes.set(n.id, n); return n.id; };
  const edge = (from, to, kind, basis, evidencePath, line, extractor, extra = {}) => {
    const e = { from, to, kind, basis, evidence: { path: evidencePath, line }, extractor, ...extra };
    edges.set(`${from}\0${to}\0${kind}\0${extractor}\0${String(line).padStart(9, '0')}\0${extra.group ?? ''}`, e);
  };

  for (const f of read) {
    check();
    node({ id: fileId(f.path), kind: 'file', path: f.path, name: path.posix.basename(f.path), bytes: f.bytes, sha256: f.sha256, ...(f.binary ? { binary: true } : {}) });
    let child = f.path;
    let childId = fileId(f.path);
    while (child.includes('/')) {
      const dir = path.posix.dirname(child);
      const id = node({ id: `directory:${ROOT_ID}/${dir}`, kind: 'directory', path: dir, name: path.posix.basename(dir) });
      edge(id, childId, 'contains', 'matched', child, 0, 'fs');
      child = dir;
      childId = id;
    }
  }

  const pkg = (name) => node({ id: `package:${ROOT_ID}/${name}`, kind: 'package', name: safeName(name) });

  for (const r of records) {
    check();
    const from = fileId(r.path);
    for (const i of r.imports ?? []) {
      const to = resolveSpecifier(r.path, i.specifier, files);
      const extra = i.typeOnly ? { typeOnly: true } : {};
      if (to.file !== undefined) edge(from, fileId(to.file), 'imports', 'matched', r.path, i.line, r.extractor, extra);
      else if (to.package !== undefined) edge(from, pkg(to.package), 'imports', 'matched', r.path, i.line, r.extractor, extra);
      else {
        const reason = to.reason === 'missing' && fs.existsSync(path.join(root, to.base)) ? 'excluded' : to.reason;
        unresolved.push({ path: r.path, line: i.line, reason });
      }
    }
    for (const d of r.dependencies ?? []) {
      if (d.name.length <= 214 && PACKAGE.test(d.name)) edge(from, pkg(d.name), 'depends-on', 'declared', r.path, d.line, r.extractor, { group: d.group });
    }
    for (const e of r.entries ?? []) {
      const to = join(path.posix.dirname(r.path), e.target);
      if (to !== null && files.has(to)) edge(from, fileId(to), 'exports', 'declared', r.path, e.line, r.extractor);
    }
    const seen = new Map();
    for (const h of r.headings ?? []) {
      const name = safeName(h.name);
      const times = (seen.get(name) ?? 0) + 1;
      seen.set(name, times);
      const id = node({ id: `heading:${ROOT_ID}/${r.path}#${name}${times > 1 ? `~${times}` : ''}`, kind: 'heading', path: r.path, name, line: h.line, endLine: h.endLine });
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
        errors: errors.sort((a, b) => cmp(a.path, b.path)),
        unresolved: unresolved.sort((a, b) => cmp(a.path, b.path) || a.line - b.line || cmp(a.reason, b.reason)),
      },
      nodes: [...nodes.values()].sort((a, b) => cmp(a.id, b.id)),
      edges: [...edges.keys()].sort(cmp).map((k) => edges.get(k)),
      groups: [],
    },
  };
}

/** One node and one edge per line: a tracked graph has to be reviewable in a diff. */
export function serialise(graph) {
  const list = (items) => (items.length ? `[\n${items.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]` : '[]');
  const { nodes, edges, ...rest } = graph;
  const head = Object.entries(rest).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  return `{\n${head.join(',\n')},\n  "nodes": ${list(nodes)},\n  "edges": ${list(edges)}\n}\n`;
}
