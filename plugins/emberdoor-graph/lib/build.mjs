/**
 * Builds the graph from the tree. The result depends on the files and the settings only: no time, no
 * absolute path, no user name, no file content. Every list is sorted by code unit, so the same tree
 * gives the same bytes on every system. An import that cannot be proven gets no edge: it goes to
 * `build.unresolved`, where every answer counts it.
 *
 * What one file adds to the graph (its headings, edges and unresolved imports) is made on its own, so
 * that lib/incremental.mjs can take it from the previous graph when nothing it depends on changed.
 */
import path from 'node:path';
import { scan, treeDigest, CouldNotMeasure, deadline } from './scope.mjs';
import { EXTRACTORS, RUN, readers } from './extract.mjs';
import { PACKAGE, join, manifests, possible, resolveLink, resolveSpecifier, shapeOf } from './resolve.mjs';
import { javaIndex, resolveJava, resolvePython } from './resolve-langs.mjs';
import { groupFiles } from './group.mjs';
import { isList, longerNames, pointed, shown } from './naming.mjs';
import { redact } from './redact.mjs';
import { isAddressList, isSourceList, listedSources, sourceMap } from './sources.mjs';

const ROOT_ID = 'root';
export const MAX_GRAPH_BYTES = 64 * 1024 * 1024;
/** Records held while the tree is read; past this the build stops before memory does. */
export const MAX_TOTAL_RECORDS = 200_000;

export const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** `%`, `#` and `~` separate the parts of an id, so inside a part they are written as codes. */
const part = (s) => s.normalize('NFC').replace(/[%#~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
export const fileId = (rel) => `file:${ROOT_ID}/${part(rel)}`;
export const conceptId = (name) => `concept:${ROOT_ID}/${part(name.replace(/^[/\\]+/, '') || '-')}`;
export const folderId = (rel) => `directory:${ROOT_ID}/${part(rel)}`;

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

const compareEdges = (a, b) => cmp(a.from, b.from) || cmp(a.kind, b.kind) || cmp(a.to, b.to)
  || cmp(a.evidence.path, b.evidence.path) || a.evidence.line - b.evidence.line || cmp(a.extractor, b.extractor) || cmp(a.group ?? '', b.group ?? '');

/** The records of one file, and why an extractor could not read it. */
function extract(f, check) {
  const records = [];
  const errors = [];
  for (const x of readers(f.rel, f.text)) {
    let result;
    if (f.binary) result = { error: 'read as binary (UTF-16 looks like this)' };
    else {
      check(); // a slow file is stopped inside the extractor too
      try { result = RUN[x.id](f.text.replace(/^\uFEFF/, ''), f.rel, check); } catch (err) {
        if (err instanceof CouldNotMeasure) throw err;
        result = { error: 'the extractor failed' };
      }
    }
    const { partial, ...found } = result;
    if (result.error ?? partial) errors.push({ path: f.rel, extractor: x.id, reason: result.error ?? partial });
    if (!result.error) records.push({ path: f.rel, extractor: x.id, ...own(found) });
  }
  const weight = 1 + records.reduce((n, r) => n + Object.values(r).reduce((m, v) => m + (Array.isArray(v) ? v.reduce((k, i) => k + 1 + (i?.names?.length ?? 0), 0) : 0), 0), 0);
  return { records, errors, weight };
}

/** Collects what a file adds: a repeated edge of one line is one edge. */
function contribution(file, { records, errors, weight }) {
  const edges = new Map();
  const c = { nodes: [], unresolved: [], open: [], dangling: [], gone: [], doubts: [], errors, redacted: 0, weight, edges: [] };
  const from = fileId(file);
  const edge = (to, kind, basis, line, extractor, extra = {}) => {
    const key = `${to}\0${kind}\0${extractor}\0${line}\0${extra.group ?? ''}\0${extra.source ?? ''}`;
    // Type-only when every import of that target on that line is.
    const typeOnly = extra.typeOnly && (edges.get(key)?.typeOnly ?? !edges.has(key));
    const { typeOnly: _ignored, source = from, ...rest } = extra;
    edges.set(key, { from: source, to, kind, basis, evidence: { path: file, line }, extractor, ...rest, ...(typeOnly ? { typeOnly: true } : {}) });
  };
  /** The id of a package node; null, and counted, when the name has the shape of a credential. */
  const pkg = (ecosystem, name) => {
    if (redact(name).redacted) { c.redacted += 1; return null; }
    const id = `package:${ROOT_ID}/${ecosystem}/${part(name)}`;
    c.nodes.push({ id, kind: 'package', name: safeName(name) });
    return id;
  };
  return { c, edge, pkg, records, finish: () => ({ ...c, edges: [...edges.values()] }) };
}

/** Is `rel`, or a folder it lies in, one of the paths passed over? By name and not on disk, where case may not count. */
function within(left, rel) {
  for (let at = rel; at !== '.'; at = path.posix.dirname(at)) if (left.has(at)) return true;
  return false;
}

/** Resolves the records of one file against the tree. */
function relate(file, extracted, tree, check) {
  const { c, edge, pkg, records, finish } = contribution(file, extracted);
  const imported = (to, line, extractor, extra = {}, asked = {}) => {
    if (to.file !== undefined) edge(fileId(to.file), 'imports', 'matched', line, extractor, extra);
    else if (to.package !== undefined) {
      const id = pkg('npm', to.package);
      if (id) edge(id, 'imports', 'matched', line, extractor, extra);
    } else {
      const outside = to.reason === 'missing' && to.base !== undefined && within(tree.left, to.base);
      c.unresolved.push({ path: file, line, reason: outside ? 'excluded' : to.reason });
      c.open.push({ path: file, line, reason: to.reason, ...(to.files ? { files: to.files, why: to.why } : {}), ...(to.owner !== undefined ? { owner: to.owner } : {}), ...asked });
      if (to.base !== undefined) c.dangling.push({ path: file, line, base: to.base });
    }
  };
  const record = records.some((r) => r.records?.length);
  for (const r of records) {
    check();
    for (const i of r.imports ?? []) {
      const to = i.unproven ? { reason: 'unproven' } : resolveSpecifier(file, i.specifier, tree.files, tree.known, tree.aliases, tree.shape);
      imported(i.renamed && to.file !== undefined ? possible([to.file], 'require under another name') : to, i.line, r.extractor, i.typeOnly ? { typeOnly: true } : {}, { specifier: i.specifier, folder: i.folder });
    }
    for (const i of r.python ?? []) {
      check();
      for (const to of i.unread ? [{ reason: 'unread' }] : resolvePython(file, i, tree.files, tree.shape)) imported(to, i.line, r.extractor, {}, { python: i });
    }
    for (const i of r.java ?? []) {
      check();
      const to = i.unread ? { reason: 'unread' } : resolveJava(file, i, r.home, tree.java);
      if (to !== null && to.file !== file) imported(to, i.line, r.extractor, {}, { java: i });
    }
    const ecosystem = file.endsWith('.claude-plugin/plugin.json') ? 'claude-plugin' : 'npm';
    for (const d of r.dependencies ?? []) {
      const id = d.name.length <= 214 && PACKAGE.test(d.name) ? pkg(ecosystem, d.name) : null;
      if (id) edge(id, 'depends-on', 'declared', d.line, r.extractor, { group: d.group });
    }
    for (const e of r.entries ?? []) {
      const to = join(path.posix.dirname(file), e.target);
      if (to !== null && tree.files.has(to)) edge(fileId(to), 'exports', 'declared', e.line, r.extractor);
    }
    for (const w of r.runs ?? []) { // a script runs in the folder of its package.json
      const to = join(path.posix.dirname(file), w.target);
      if (to !== null && to !== file && tree.files.has(to)) edge(fileId(to), 'references', 'matched', w.line, r.extractor);
    }
    const ids = new Map();
    for (const x of r.records ?? []) {
      const times = (ids.get(x.rid) ?? 0) + 1;
      ids.set(x.rid, times);
      const title = redact(x.name);
      if (title.redacted) c.redacted += 1;
      const id = `${x.kind}:${ROOT_ID}/${part(file)}#${part(x.rid)}${times > 1 ? `~${times}` : ''}`;
      c.nodes.push({ id, kind: x.kind, path: file, name: safeName(`${`${x.rid} ${title.text.slice(0, 200)}`.trim()}${x.standing ?? ''}`), line: x.line });
      const to = new Set();
      const certain = (t, line) => { const end = t.file === undefined ? folderId(t.folder) : fileId(t.file); if (!to.has(end)) { to.add(end); edge(end, 'constrains', 'matched', line, r.extractor, { source: id }); } }; // the first line that names it is enough
      const row = (m) => ({ path: file, line: m.line, rid: x.rid, kind: 'constrains', source: id });
      const parted = new Set(); // longer texts whose pieces are no names of their own, or may not be
      const whole = new Set(); // those that are one file
      for (const m of x.mentions) {
        const longer = (m.within ?? []).filter((w) => parted.has(`${m.line}\0${w}`));
        if (longer.some((w) => whole.has(`${m.line}\0${w}`))) continue;
        const t = pointed(file, m.target, tree, { check });
        if (m.pieces) {
          const one = t?.file !== undefined;
          if (one || !(m.command || isList(file, m.pieces, tree))) parted.add(`${m.line}\0${m.target}`);
          if (one) whole.add(`${m.line}\0${m.target}`);
          if (!one && !t?.files) continue;
        }
        const near = longer.length ? [] : longerNames(file, m, tree);
        if (t === null && !near.length) continue;
        const part = longer[0] ?? (near.length ? path.posix.basename(near[0]) : null);
        if (t === null) c.doubts.push({ ...row(m), files: near, folders: [], why: `${shown(m.target)} may be part of the name ${shown(part)}` });
        else if (t.gone !== undefined) { if (part === null && !within(tree.left, t.gone)) c.gone.push({ path: file, line: m.line, rid: x.rid, target: t.gone }); }
        else if (t.lost !== undefined) c.doubts.push({ ...row(m), why: t.lost, ...(t.wide ? { wide: t.wide } : {}) });
        else if (t.files) c.doubts.push({ ...row(m), files: t.files, folders: t.folders, why: t.why });
        else if (part !== null) c.doubts.push({ ...row(m), files: [...new Set([...(t.file === undefined ? [] : [t.file]), ...near])], folders: t.folder === undefined ? [] : [t.folder], why: `${shown(m.target)} may be part of the name ${shown(part)}` });
        else certain(t, m.line);
      }
    }
    const seen = new Map();
    for (const h of r.headings ?? []) {
      const name = safeName(h.name);
      const key = name.normalize('NFC');
      const times = (seen.get(key) ?? 0) + 1;
      seen.set(key, times);
      if (h.redacted) c.redacted += 1;
      const id = `heading:${ROOT_ID}/${part(file)}#${part(name)}${times > 1 ? `~${times}` : ''}`;
      c.nodes.push({ id, kind: 'heading', path: file, name, line: h.line, endLine: h.endLine });
      edge(id, 'contains', 'matched', h.line, r.extractor);
    }
    for (const l of r.links ?? []) {
      const near = l.how === 'link' ? resolveLink(file, l.target, tree.files, { near: true }) : null;
      const t = r.extractor !== 'markdown' || near !== null ? { file: near ?? resolveLink(file, l.target, tree.files) ?? undefined } : pointed(file, l.target, tree, { loose: true });
      if (t?.file !== undefined) edge(fileId(t.file), 'references', 'matched', l.line, r.extractor);
      else if (t?.files && !record) c.doubts.push({ path: file, line: l.line, kind: 'references', source: fileId(file), files: t.files, folders: [], why: t.why });
    }
  }
  return finish();
}

/** The node of one file as scan() gives it. */
export const fileNode = (f) => ({ id: fileId(f.rel), kind: 'file', path: f.rel, name: safeName(path.posix.basename(f.rel)), bytes: f.bytes, sha256: f.sha256, ...(f.binary ? { binary: true } : {}) });

/** Directories are met many times and packages by many files; a file or a heading must be new. */
function nodeSet() {
  const nodes = new Map();
  const add = (n) => {
    const there = nodes.get(n.id);
    if (there && (n.kind === 'file' || n.kind === 'heading' || there.path !== n.path)) throw new CouldNotMeasure(`two things would get the id ${n.id}`);
    if (!there) nodes.set(n.id, n);
    return n.id;
  };
  return { nodes, add };
}

/** The files and folders themselves, from the list of what was read. A document that is only listed gets its name (lib/sources.mjs). */
function structure(read, add, sources, listed) {
  const edges = new Map();
  const named = listed.map((p) => ({ path: p, node: { id: fileId(p), kind: 'file', path: p, name: safeName(path.posix.basename(p)) } }));
  for (const f of [...read, ...named]) {
    let child = f.path;
    let childId = add(f.node ?? { ...fileNode({ ...f, rel: f.path }), ...(sources.has(f.path) ? { sourceUrl: sources.get(f.path) } : {}) });
    while (child.includes('/')) {
      const dir = path.posix.dirname(child);
      const id = add({ id: folderId(dir), kind: 'directory', path: dir, name: safeName(path.posix.basename(dir)) });
      if (edges.has(childId)) break;
      edges.set(childId, { from: id, to: childId, kind: 'contains', basis: 'matched', evidence: { path: child, line: 0 }, extractor: 'fs' });
      child = dir;
      childId = id;
    }
  }
  return [...edges.values()];
}

/**
 * `{ graph, shown, ignored, dangling, open, gone, unopened, parts, times }`: the graph; what was left out, by path; how many entries git
 * ignores, which is a fact of this machine and so is not in the graph; the imports whose target is not
 * there; every import with no edge and what it asked for; every path passed over; the paths a record names that are not there; what each file added; and when each file was last written, for the stamp and never for the graph. `reuse(file)` may give what an unchanged file added last time.
 */
export function build(root, settings, { maxRecords = MAX_TOTAL_RECORDS, reuse = () => null } = {}) {
  const read = [];
  const extracted = new Map();
  const parts = new Map();
  const check = deadline(settings.deadlineSeconds);
  let held = 0;
  let sources = new Map();
  const listed = [];
  const { skipped, ignored, shown, left, unopened, ignoreRules } = scan(root, settings, (f) => {
    read.push({ path: f.rel, sha256: f.sha256, bytes: f.bytes, binary: f.binary, mtimeMs: f.mtimeMs, by: readers(f.rel, f.text).map((x) => x.id) });
    if (!f.binary && isAddressList(f.rel)) sources = new Map([...sources, ...sourceMap(f.rel, f.text)]);
    if (!f.binary && isSourceList(f.rel)) listed.push(...listedSources(f.rel, f.text));
    const before = reuse(f);
    if (before) parts.set(f.rel, before); else extracted.set(f.rel, extract(f, check));
    held += (before ?? extracted.get(f.rel)).weight;
    if (held > maxRecords) throw new CouldNotMeasure(`more than ${maxRecords} names and references; set graph.exclude`);
  });
  if (!read.length) throw new CouldNotMeasure('no file is in scope: nothing to build, and no graph was written');

  const files = new Set(read.map((f) => f.path));
  const folders = new Set();
  for (const f of files) for (let dir = path.posix.dirname(f); dir !== '.' && !folders.has(dir); dir = path.posix.dirname(dir)) folders.add(dir);
  const tree = { files, folders, known: manifests([...extracted.values()].flatMap((x) => x.records)), java: javaIndex(files), shape: shapeOf(files), aliases: settings.aliases, left };
  const { nodes, add } = nodeSet();
  const edges = structure(read, add, sources, listed.filter((p) => !files.has(p)));
  for (const [file, x] of extracted) parts.set(file, relate(file, x, tree, check));
  const all = [...parts.values()];
  for (const p of all) { p.nodes.forEach(add); for (const e of p.edges) edges.push(e); }
  const errors = all.flatMap((p) => p.errors).sort((a, b) => cmp(a.path, b.path) || cmp(a.extractor, b.extractor));
  const failed = new Set(errors.map((e) => `${e.path}\0${e.extractor}`));
  const covered = (x) => read.filter((f) => (x.id === 'fs' || f.by.includes(x.id)) && !failed.has(`${f.path}\0${x.id}`)).length;

  return {
    shown,
    ignored,
    parts,
    times: new Map(read.map((f) => [f.path, f.mtimeMs])),
    dangling: all.flatMap((p) => p.dangling),
    open: all.flatMap((p) => p.open ?? []),
    gone: all.flatMap((p) => p.gone ?? []).sort((a, b) => cmp(a.path, b.path) || a.line - b.line || cmp(a.target, b.target)),
    doubts: all.flatMap((p) => p.doubts ?? []).sort((a, b) => cmp(a.path, b.path) || a.line - b.line || cmp(a.why, b.why)),
    unopened,
    graph: {
      schema: 'graph.v1',
      producedBy: 'emberdoor-graph',
      roots: [{ id: ROOT_ID, label: '.' }],
      build: {
        complete: errors.length === 0,
        ignoreRules,
        digest: treeDigest(read),
        extractors: EXTRACTORS.map((x) => ({ id: x.id, version: x.version, tier: x.tier, files: covered(x), blind: x.blind })),
        skipped: Object.entries(skipped).map(([reason, count]) => ({ reason, count })),
        binary: read.filter((f) => f.binary).length,
        extractorErrors: errors.length,
        errors,
        unresolved: all.flatMap((p) => p.unresolved).sort((a, b) => cmp(a.path, b.path) || a.line - b.line || cmp(a.reason, b.reason)),
        redacted: all.reduce((n, p) => n + p.redacted, 0),
      },
      nodes: [...nodes.values()].sort((a, b) => cmp(a.id, b.id)),
      edges: edges.sort(compareEdges),
      groups: groupFiles([...files], fileId, (dir) => { const name = tree.known.manifests.get(`${dir}/package.json`)?.name; return typeof name === 'string' && name ? safeName(redact(name).text.slice(0, 200)) : null; }),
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
