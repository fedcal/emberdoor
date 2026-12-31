/**
 * One HTML file a person opens from the disk: the drawing, the folders, a search, and the same boxes and lines as
 * text. It holds its data and loads nothing: its policy lets the browser run the two scripts of data/view.html and
 * no other, and make no request. Made from sorted lists, so the same graph gives the same page.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { folderOfGroup, groupEdges } from './group.mjs';
import { clean } from './query.mjs';

/** Boxes in one drawing, when `graph.viewNodeLimit` does not say. */
export const VIEW_NODE_LIMIT = 150;
const DRAWN = (n) => n.kind !== 'heading' && n.kind !== 'directory';

const html = (s) => clean(s).replace(/[&<>"=]/g, (c) => `&#${c.charCodeAt(0)};`).replace(/(https?):/gi, '$1&#58;').toWellFormed();
/** JSON that is data to every reader of the page: it ends no script, opens no tag and holds nothing that looks like an address. */
const embedded = (value) => JSON.stringify(value).replace(/[<>&=]/g, (c) => `\\u00${c.charCodeAt(0).toString(16)}`).replace(/(https?):/gi, '$1\\u003a');
const hash = (text) => `'sha256-${crypto.createHash('sha256').update(text).digest('base64')}'`;

function dataOf(graph, possible, limit) {
  const at = new Map(graph.nodes.map((n, i) => [n.id, i]));
  const files = new Map(graph.nodes.filter((n) => n.kind === 'file').map((n) => [n.path, at.get(n.id)]));
  const group = new Map(graph.groups.map((g, i) => [g.id, i]));
  const place = (e) => [clean(e.path), e.line];
  return {
    limit,
    nodes: graph.nodes.map((n) => [n.kind, clean(n.name), n.path === undefined ? 0 : clean(n.path), n.line ?? 0]),
    edges: graph.edges.map((e) => [at.get(e.from), at.get(e.to), e.kind, e.basis, ...place(e.evidence)]),
    groups: graph.groups.map((g) => [clean(folderOfGroup(g)), clean(g.name), g.nodes.map((id) => at.get(id))]),
    links: groupEdges(graph).links.map((l) => [group.get(l.from), group.get(l.to), l.edges, ...place(l.first.evidence)]),
    possible: possible.flatMap((o) => o.files.map((f) => [files.get(o.path), files.get(f), o.line, clean(o.why)])).filter(([a, b]) => a !== undefined && b !== undefined),
  };
}

/** The page as text. `possible` are the imports that may be one of some files, `notes` what the graph could not read. */
export function viewPage(graph, { possible = [], notes = [], limit = VIEW_NODE_LIMIT } = {}) {
  const drawn = graph.nodes.filter(DRAWN).length;
  const over = drawn > limit;
  const template = fs.readFileSync(new URL('../data/view.html', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const [style] = /(?<=<style>)[\s\S]*?(?=<\/style>)/.exec(template);
  const scripts = [...template.matchAll(/<script id="(?:model|page)">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const values = {
    policy: `default-src 'none'; script-src ${scripts.map(hash).join(' ')}; style-src ${hash(style)}; base-uri 'none'; form-action 'none'`,
    counts: `${graph.nodes.length} nodes and ${graph.edges.length} edges, read from the files of the project. Folders and headings are nodes too and are not drawn.`,
    limit: over ? `<p id="limit">This page opens on the groups, because ${drawn} files, packages and records are more than the ${limit} boxes one drawing holds (graph.viewNodeLimit).</p>\n` : '',
    open: notes.length ? ' open' : '',
    notes: [...notes, 'A load by a computed name, configuration or a tool is not in the graph.'].map((n) => `<li>${html(n.replace(/^note: /, ''))}</li>`).join('\n'),
    view: over ? 'groups' : 'all',
    data: embedded(dataOf(graph, possible, limit)),
  };
  // One pass with a function: a value that holds `{{` or `$&` is not read as a place or a pattern.
  return template.replace(/\{\{([a-z]+)\}\}/g, (_, name) => values[name]);
}
