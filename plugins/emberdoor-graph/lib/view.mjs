/**
 * One HTML file a person opens from the disk: the drawing, the folders, a search, and the same boxes and lines as
 * text. It holds its data and loads nothing: its policy lets the browser run the two scripts of data/view.html and
 * no other, and make no request. Made from sorted lists, so the same graph gives the same page.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { folderOfGroup, groupEdges } from './group.mjs';
import { fileId, folderId } from './build.mjs';
import { clean } from './query.mjs';

/** Boxes in one drawing, when `graph.viewNodeLimit` does not say. */
export const VIEW_NODE_LIMIT = 150;
/** Files, packages and records, and a folder only where a record names it: else that record would have no line. */
const drawnOf = (graph, doubts) => {
  const named = new Set([...graph.edges.filter((e) => e.kind === 'constrains').map((e) => e.to), ...doubts.flatMap((o) => (o.folders ?? []).map(folderId))]);
  return (n) => n.kind !== 'heading' && (n.kind !== 'directory' || named.has(n.id));
};

const html = (s) => clean(s).replace(/[&<>"=]/g, (c) => `&#${c.charCodeAt(0)};`).replace(/(https?):/gi, '$1&#58;').toWellFormed();
/** JSON that is data to every reader of the page: it ends no script, opens no tag and holds nothing that looks like an address. */
const embedded = (value) => JSON.stringify(value).replace(/[<>&=]/g, (c) => `\\u00${c.charCodeAt(0).toString(16)}`).replace(/(https?):/gi, '$1\\u003a');
const hash = (text) => `'sha256-${crypto.createHash('sha256').update(text).digest('base64')}'`;

/** What records, and links that are only possible, say between groups: beside the imports, which `groupEdges` counts. */
function between(graph, possible, doubts, group) {
  const of = new Map(graph.groups.flatMap((g) => g.nodes.map((id) => [id, group.get(g.id)])));
  const lies = new Map(graph.groups.map((g, i) => [folderOfGroup(g), i]));
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const rows = new Map();
  const add = (from, to, what, path, line) => {
    const known = typeof to === 'number';
    if (from === undefined || to === undefined || from === to) return;
    const key = `${from}\0${to}\0${what}`;
    if (rows.has(key)) rows.get(key)[4] += 1; else rows.set(key, [from, known ? to : null, known ? '' : clean(to), what, 1, clean(path), line]);
  };
  const place = (kind, p) => (kind === 'file' ? of.get(fileId(p)) : lies.get(p) ?? p);
  for (const e of graph.edges) if (e.kind === 'constrains') add(of.get(fileId(e.evidence.path)), e.to.startsWith('directory:') ? place('directory', nodes.get(e.to).path) : of.get(e.to), 'record line(s) name', e.evidence.path, e.evidence.line);
  for (const o of [...possible, ...doubts.filter((x) => x.files)]) {
    const to = new Set([...o.files.map((f) => place('file', f)), ...(o.folders ?? []).map((f) => place('directory', f))]);
    for (const t of to) add(of.get(fileId(o.path)), t, o.kind === 'constrains' ? 'record line(s) may name' : 'possible link(s) to', o.path, o.line);
  }
  return [...rows.values()];
}

function dataOf(graph, possible, doubts, limit) {
  const at = new Map(graph.nodes.map((n, i) => [n.id, i]));
  const drawn = drawnOf(graph, doubts);
  const ends = (o) => [...o.files.map(fileId), ...(o.folders ?? []).map(folderId)].map((id) => at.get(id));
  const group = new Map(graph.groups.map((g, i) => [g.id, i]));
  const place = (e) => [clean(e.path), e.line];
  return {
    limit,
    nodes: graph.nodes.map((n) => [n.kind, clean(n.name), n.path === undefined ? 0 : clean(n.path), n.line ?? 0]),
    edges: graph.edges.map((e) => [at.get(e.from), at.get(e.to), e.kind, e.basis, ...place(e.evidence)]),
    groups: graph.groups.map((g) => [clean(folderOfGroup(g)), clean(g.name), g.nodes.map((id) => at.get(id))]),
    links: groupEdges(graph).links.map((l) => [group.get(l.from), group.get(l.to), l.edges, ...place(l.first.evidence)]),
    possible: [...possible, ...doubts.filter((o) => o.files)].flatMap((o) => ends(o).map((to) => [at.get(o.source ?? fileId(o.path)), to, o.line, clean(o.why), o.kind ?? 'imports', clean(o.path)])).filter(([a, b]) => a !== undefined && b !== undefined),
    folders: graph.nodes.flatMap((n, i) => (n.kind === 'directory' && drawn(n) ? [i] : [])),
    between: between(graph, possible, doubts, group),
    wide: doubts.filter((o) => o.wide).map((o) => [at.get(o.source), clean(`${o.path} line ${o.line}: ${o.why}`)]),
  };
}

/** The page as text. `possible` are the imports that may be one of some files, `notes` what the graph could not read. */
export function viewPage(graph, { possible = [], doubts = [], notes = [], limit = VIEW_NODE_LIMIT } = {}) {
  const drawn = graph.nodes.filter(drawnOf(graph, doubts)).length;
  const over = drawn > limit;
  const template = fs.readFileSync(new URL('../data/view.html', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const [style] = /(?<=<style>)[\s\S]*?(?=<\/style>)/.exec(template);
  const scripts = [...template.matchAll(/<script id="(?:model|page)">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const values = {
    policy: `default-src 'none'; script-src ${scripts.map(hash).join(' ')}; style-src ${hash(style)}; base-uri 'none'; form-action 'none'`,
    counts: `${graph.nodes.length} nodes and ${graph.edges.length} edges, read from the files of the project. Headings are nodes too and are not drawn; a folder is drawn only where a record names it.`,
    limit: over ? `<p id="limit">This page opens on the groups, because ${drawn} files, packages and records are more than the ${limit} boxes one drawing holds (graph.viewNodeLimit).</p>\n` : '',
    open: notes.length ? ' open' : '',
    notes: [...notes, 'A load by a computed name, configuration or a tool is not in the graph.'].map((n) => `<li>${html(n.replace(/^note: /, ''))}</li>`).join('\n'),
    view: over ? 'groups' : 'all',
    data: embedded(dataOf(graph, possible, doubts, limit)),
  };
  // One pass with a function: a value that holds `{{` or `$&` is not read as a place or a pattern.
  return template.replace(/\{\{([a-z]+)\}\}/g, (_, name) => values[name]);
}
