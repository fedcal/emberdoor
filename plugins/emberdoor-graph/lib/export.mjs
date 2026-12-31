/** The graph as text other tools read. Computed from sorted ids, so the same graph gives the same file. */
import { folderOfGroup, groupEdges } from './group.mjs';
import { clean, titled } from './query.mjs';

export const FORMATS = Object.freeze(['graphml', 'dot', 'mermaid', 'svg']);
/** More nodes than this cannot be read in a drawing: it shows the groups instead. */
const DRAWN = 60;

const xml = (s) => clean(s).replace(/[&<>"\ufffe\uffff]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? ' ').toWellFormed();
const dotted = (s) => `"${clean(s).replace(/[\\"]/g, '\\$&')}"`;
const mermaidText = (s) => clean(s).replace(/[^\p{L}\p{N} ./@_-]/gu, (c) => `#${c.codePointAt(0)};`);

function graphml(graph, groups, gaps) {
  const at = new Map(graph.nodes.map((n, i) => [n.id, `n${i}`]));
  const keys = [['id', 'node'], ['kind', 'node'], ['name', 'node'], ['path', 'node'], ['kind', 'edge'], ['basis', 'edge'], ['evidence', 'edge']];
  const data = (key, value) => (value === undefined ? '' : `<data key="${key}">${xml(value)}</data>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    ...gaps.map((g) => `<!-- ${xml(g).replace(/-(?=-|$)/g, '- ')} -->`),
    '<graphml xmlns="http://graphml.graphdrawing.org/xmlns">',
    ...keys.map(([name, on]) => `  <key id="${on}-${name}" for="${on}" attr.name="${name}" attr.type="string"/>`),
    '  <graph id="project" edgedefault="directed">',
    ...graph.nodes.map((n) => `    <node id="${at.get(n.id)}">${data('node-id', n.id)}${data('node-kind', n.kind)}${data('node-name', n.name)}${data('node-path', n.path)}</node>`),
    ...graph.edges.map((e, i) => `    <edge id="e${i}" source="${at.get(e.from)}" target="${at.get(e.to)}">${data('edge-kind', e.kind)}${data('edge-basis', e.basis)}${data('edge-evidence', `${e.evidence.path}:${e.evidence.line}`)}</edge>`),
    '  </graph>', '</graphml>',
  ];
}

const dot = (graph, groups, gaps) => [
  ...gaps.map((g) => `// ${clean(g)}`),
  'digraph project {',
  ...graph.nodes.map((n) => `  ${dotted(n.id)} [label=${dotted(titled(n))}, kind=${dotted(n.kind)}];`),
  ...graph.edges.map((e) => `  ${dotted(e.from)} -> ${dotted(e.to)} [kind=${dotted(e.kind)}, basis=${dotted(e.basis)}];`),
  '}',
];

/** What a drawing shows: files, packages and records with the edges between them, or the groups when they are too many. */
function drawing(graph, groups) {
  const shown = graph.nodes.filter((n) => n.kind !== 'heading' && n.kind !== 'directory');
  if (groups || shown.length > DRAWN) {
    return {
      note: groups ? 'groups' : `groups, because the graph has ${shown.length} nodes and the limit is ${DRAWN}`,
      nodes: graph.groups.map((g) => ({ id: g.id, text: folderOfGroup(g) })), edges: groupEdges(graph).links,
    };
  }
  const ids = new Set(shown.map((n) => n.id));
  const pairs = new Map();
  for (const e of graph.edges) if (ids.has(e.from) && ids.has(e.to)) pairs.set(`${e.from}\0${e.to}`, { from: e.from, to: e.to });
  return { note: 'files, packages and records', nodes: shown.map((n) => ({ id: n.id, text: n.kind === 'file' ? n.path : n.name })), edges: [...pairs.values()] };
}

function mermaid(graph, groups, gaps) {
  const d = drawing(graph, groups);
  const at = new Map(d.nodes.map((n, i) => [n.id, `n${i}`]));
  return [`%% ${d.note}`, ...gaps.map((g) => `%% ${clean(g)}`), 'flowchart LR', ...d.nodes.map((n) => `  ${at.get(n.id)}["${mermaidText(n.text)}"]`), ...d.edges.map((e) => `  ${at.get(e.from)} --> ${at.get(e.to)}`)];
}

const [WIDE, HIGH, GAP, LETTERS] = [220, 32, 48, 30];
const short = (s) => { const c = [...clean(s)]; return c.length > LETTERS ? `…${c.slice(1 - LETTERS).join('')}` : c.join(''); };

/** Boxes on a grid in the order of their ids, and a line for each edge. The whole name is in the title of a box. */
function svg(graph, groups, gaps) {
  const d = drawing(graph, groups);
  const columns = Math.max(1, Math.ceil(Math.sqrt(d.nodes.length)));
  const at = new Map(d.nodes.map((n, i) => [n.id, { x: GAP + (i % columns) * (WIDE + GAP), y: GAP + Math.floor(i / columns) * (HIGH + GAP) }]));
  const width = GAP + columns * (WIDE + GAP);
  const height = GAP + Math.max(1, Math.ceil(d.nodes.length / columns)) * (HIGH + GAP);
  const line = ({ from, to }) => { const [a, b] = [at.get(from), at.get(to)]; return `  <line x1="${a.x + WIDE / 2}" y1="${a.y + HIGH}" x2="${b.x + WIDE / 2}" y2="${b.y}" stroke="#555555" marker-end="url(#to)"/>`; };
  const box = (n) => { const p = at.get(n.id); return `  <g><title>${xml(n.text)}</title><rect x="${p.x}" y="${p.y}" width="${WIDE}" height="${HIGH}" fill="#ffffff" stroke="#222222"/><text x="${p.x + 8}" y="${p.y + 21}" fill="#222222">${xml(short(n.text))}</text></g>`; };
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" font-family="monospace" font-size="12">`,
    `  <title>Project graph: ${xml(d.note)}</title>`,
    ...(gaps.length ? [`  <desc>${xml(gaps.join('; '))}</desc>`] : []),
    '  <defs><marker id="to" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L8 4L0 8z" fill="#555555"/></marker></defs>',
    `  <rect width="${width}" height="${height}" fill="#ffffff"/>`,
    ...d.edges.filter((e) => e.from !== e.to).map(line), ...d.nodes.map(box), '</svg>',
  ];
}

const MAKE = { graphml, dot, mermaid, svg };

/** `notes` say what the graph could not read or follow: a drawing looks complete, so the file carries them. */
export function exported(graph, format, groups, notes = []) {
  if (!FORMATS.includes(format)) return { code: 1, lines: [`export needs --format with one of ${FORMATS.join(', ')}`] };
  return { code: 0, lines: MAKE[format](graph, groups, notes.map((n) => n.replace(/^note: /, ''))) };
}
