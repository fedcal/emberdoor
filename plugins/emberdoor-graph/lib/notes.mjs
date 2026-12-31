/** Two exports that need no connection: Cypher statements for a graph database, and a folder of notes with one file per node. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CouldNotMeasure } from './scope.mjs';
import { currentGraph } from './current.mjs';
import { clean } from './query.mjs';
import { RECORD_KINDS, titleOf } from './records.mjs';
import { safeWrite } from './safe-write.mjs';

/** A value as openCypher writes it. */
export const literal = (v) => {
  if (Array.isArray(v)) return `[${v.map(literal).join(', ')}]`;
  if (v !== null && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `${k}: ${literal(x)}`).join(', ')}}`;
  return typeof v === 'string' ? `'${clean(v).replace(/[\\']/g, '\\$&')}'` : String(v ?? null);
};

/** The id a record has in its file, as it stands in the id of its node (`part` in lib/build.mjs). */
const recordId = (n) => decodeURIComponent(n.id.slice(n.id.lastIndexOf('#') + 1).replace(/~\d+$/, ''));

/**
 * The graph without the titles of facts, runbooks, decisions and requirements, because a title can hold the name of a
 * person. The heading of a file is often the title of its record, and is in the id of its node too, so no heading of
 * such a file stays. `{ graph, records, titles, headings }`: the numbers are those of the graph that came in.
 */
export function untitled(graph, keep = false) {
  const records = graph.nodes.filter((n) => RECORD_KINDS.includes(n.kind));
  const files = new Set(records.map((n) => n.path));
  const gone = new Set(graph.nodes.filter((n) => n.kind === 'heading' && files.has(n.path)).map((n) => n.id));
  const numbers = { records: records.length, titles: records.filter((n) => titleOf(n) !== recordId(n)).length, headings: gone.size };
  if (keep) return { graph, ...numbers };
  const nodes = graph.nodes.filter((n) => !gone.has(n.id)).map((n) => (RECORD_KINDS.includes(n.kind) ? { ...n, name: recordId(n) } : n));
  return { graph: { ...graph, nodes, edges: graph.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to)) }, ...numbers };
}

/** The rows of a graph. `project` keeps two projects in one database apart: ids are unique inside one project only. */
export function rows(graph, project) {
  const nodes = graph.nodes.map((n) => ({ project, id: n.id, kind: n.kind, name: n.name, path: n.path ?? null, sourceUrl: n.sourceUrl ?? null }));
  const edges = graph.edges.map((e) => ({ project, from: e.from, to: e.to, type: e.kind.toUpperCase().replaceAll('-', '_'), evidence: `${e.evidence.path}:${e.evidence.line}`, extractor: e.extractor, basis: e.basis }));
  return { nodes, edges };
}

/** MERGE and not CREATE: a push that stopped half way can be run again and leaves one of each. */
const NODE = 'MERGE (n:Emberdoor {project: r.project, id: r.id}) SET n.kind = r.kind, n.name = r.name, n.path = r.path, n.sourceUrl = r.sourceUrl';
const edge = (type) => `MATCH (a:Emberdoor {project: r.project, id: r.from}), (b:Emberdoor {project: r.project, id: r.to}) MERGE (a)-[e:${type} {evidence: r.evidence, extractor: r.extractor}]->(b) SET e.basis = r.basis`;

/** `[{ query, rows }]`: the same statements for the file and for a push. */
export function statements(graph, project, size = 500) {
  const { nodes, edges } = rows(graph, project);
  const cut = (query, list) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => ({ query, rows: list.slice(i * size, (i + 1) * size) }));
  const types = [...new Set(edges.map((e) => e.type))].sort();
  return [...cut(NODE, nodes), ...types.flatMap((t) => cut(edge(t), edges.filter((e) => e.type === t).map(({ type: _type, ...e }) => e)))];
}

const PROJECT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export function projectName(name) {
  if (!PROJECT.test(name)) throw new CouldNotMeasure('a project name here is letters, digits, ".", "_" and "-"');
  return name;
}

/** What a push sends, to read here first: the same option leaves the titles in. */
export function cypher(root, args, { name = 'project', titles }, { out }) {
  const list = statements(untitled(currentGraph(root), titles).graph, projectName(name), 1);
  for (const s of list) out(`WITH ${literal(s.rows[0])} AS r ${s.query};`);
  return 0;
}

/** A note is named after its node and ends with eight characters of its id, so two names that a disk treats as one stay two. */
const noteName = (n) => `${(n.path ?? n.name).replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^[-.]+/, '').slice(0, 80) || 'node'}-${crypto.createHash('sha256').update(n.id).digest('hex').slice(0, 8)}`;
const inline = (s) => clean(s).replace(/[\\`*_[\]<>#|]/g, '\\$&');

export function vaultFiles(graph) {
  const names = new Map(graph.nodes.map((n) => [n.id, noteName(n)]));
  const out = new Map();
  const [from, to] = ['from', 'to'].map((end) => { const m = new Map(); for (const e of graph.edges) m.set(e[end], [...(m.get(e[end]) ?? []), e]); return m; });
  for (const n of graph.nodes) {
    const list = (title, edges, end) => (edges?.length ? ['', `## ${title}`, '', ...edges.map((e) => `- ${e.kind} [[${names.get(e[end])}]] (${e.basis}, ${inline(e.evidence.path)}:${e.evidence.line})`)] : []);
    out.set(`${names.get(n.id)}.md`, [
      '---', `id: ${JSON.stringify(n.id)}`, `kind: ${n.kind}`, ...(n.sourceUrl ? [`source: ${JSON.stringify(n.sourceUrl)}`] : []), '---', '',
      `# ${inline(n.name)}`, '', `${n.kind}${n.path ? ` in ${inline(n.path)}` : ''}`,
      ...list('Leads to', from.get(n.id), 'to'), ...list('Used by', to.get(n.id), 'from'), '',
    ].join('\n'));
  }
  return out;
}

/** Into a folder of the project that is empty or not there: nothing a person wrote is replaced. */
export function vault(root, [folder], options, { out }) {
  const dir = path.resolve(root, folder);
  let there = [];
  try { there = fs.readdirSync(dir); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  if (there.length) throw new CouldNotMeasure(`${folder} is not empty, and nothing was written; name a new folder`);
  const files = vaultFiles(currentGraph(root));
  for (const [name, text] of files) safeWrite(root, path.join(dir, name), text);
  out(`wrote ${files.size} notes to ${folder}. They become files of this project: add the folder to graph.exclude, or the next graph holds them too`);
  return 0;
}
