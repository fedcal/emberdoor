/** Turns a question into the lines of its answer, with a note for everything that could make it incomplete. */
import fs from 'node:fs';
import path from 'node:path';
import { match, suggest, candidates, links, line, withinBudget, clean } from './query.mjs';
import { impact, neighbours, shortestPath } from './impact.mjs';

const LANGUAGES = JSON.parse(fs.readFileSync(new URL('../data/languages.json', import.meta.url), 'utf8'));
const ext = (p) => path.posix.extname(p).toLowerCase();
const isFile = (n) => n.kind === 'file';
/** Imports of this file, by files of its own language, are not read at all. */
const unread = (n) => LANGUAGES.ownLanguage.includes(ext(n.path));
const PROOF = 'note: an impact list is a place to look, not proof that nothing else breaks';

/** `a 2, b 1` for the given values, most frequent first. */
const tally = (values) => {
  const n = new Map();
  for (const v of values) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([v, k]) => `${k} ${v}`).join(', ');
};

/** What could hide an edge from an answer about imports, for the whole tree. */
export function caveats(graph, about = []) {
  // Only these can hide an edge to a file that is there; a missing target or a URL cannot.
  const hidden = graph.build.unresolved.map((u) => u.reason).filter((r) => ['alias', 'ambiguous', 'computed', 'undeclared', 'unproven', 'wildcard', 'workspace'].includes(r));
  const outside = graph.build.unresolved.filter((u) => u.reason === 'not-in-tree').length;
  const blind = graph.nodes.filter((n) => isFile(n) && LANGUAGES.importsNotRead.includes(ext(n.path))).map((n) => ext(n.path));
  const left = graph.build.skipped.filter((s) => ['excluded', 'oversize', 'unreadable'].includes(s.reason) && s.count > 0).map((s) => `${s.reason} ${s.count}`);
  return [
    ...(hidden.length ? [`note: not followed anywhere in the tree: ${tally(hidden)} import(s)`] : []),
    ...(outside ? [`note: ${outside} Python or Java import(s) name nothing found in the tree: a library, or a module outside the folders searched`] : []),
    ...(about.some((n) => ext(n.path) === '.java') ? ['note: Java classes of one package use each other without an import, and that use is not seen'] : []),
    ...(blind.length ? [`note: ${blind.length} file(s) can import and are not read for imports (${tally(blind)})`] : []),
    ...(left.length ? [`note: files not read at all (${left.join(', ')}) are not in this answer`] : []),
    ...(graph.build.complete ? [] : [`note: ${graph.build.errors.length} file(s) could not be read by an extractor (status names them)`]),
  ].map(clean);
}

const noMatch = (graph, text, kinds) => {
  const near = suggest(graph, text, { kinds });
  return { code: 1, lines: [`no ${kinds ? 'file' : 'node'} matches "${clean(text)}"`, ...(near.length ? ['nearest in the graph:', ...candidates(near)] : [])] };
};

/** `{ node }`, or `{ refusal }`: an answer with exit code 1 that lists what could have been meant. */
function one(graph, text) {
  const hits = match(graph, text, { kinds: ['file'] });
  if (!hits.length) return { refusal: noMatch(graph, text, ['file']) };
  if (hits.length > 1) return { refusal: { code: 1, lines: [`"${clean(text)}" names ${hits.length} files; say which:`, ...candidates(hits)] } };
  return { node: hits[0] };
}

const EMPTY = { imports: 'imports nothing', importers: 'no file in the graph imports it', show: 'no edge' };
const OUTWARD = ['imports', 'depends-on', 'exports', 'references'];

function edgesOf(graph, command, node, budget) {
  const found = command === 'importers' ? links(graph, node, 'in', ['imports'])
    : command === 'imports' ? links(graph, node, 'out', ['imports'])
      : [...links(graph, node, 'in'), ...links(graph, node, 'out', OUTWARD)];
  if (command !== 'show' && !found.length && unread(node)) {
    return { code: 2, lines: [`could not measure: the imports of ${ext(node.path)} files are not read, so nothing is known about ${clean(node.path)}`] };
  }
  const notes = [...(found.length ? [] : ['note: an empty answer covers only what was read; it is not proof that nothing uses the file']), ...caveats(graph, [node])];
  const head = found.length ? [] : [`${clean(node.path)}: ${EMPTY[command]}`];
  return { code: 0, lines: withinBudget(head, found.map(line), notes, budget), results: found.map((x) => x.edge), notes };
}

function outline(graph, node, budget) {
  const headings = links(graph, node, 'out', ['contains']).map((x) => x.other).filter((n) => n.kind === 'heading').sort((a, b) => a.line - b.line);
  const rows = headings.map((n) => clean(`${n.path}:${n.line}-${n.endLine}  heading  ${n.name}`));
  return { code: 0, lines: withinBudget([], rows.length ? rows : [`${clean(node.path)}: no heading`], [], budget), results: headings };
}

const labels = (graph) => { const names = new Map(graph.nodes.map((n) => [n.id, n.path ?? n.name])); return (id) => names.get(id); };
/** `distance  path:line  kind  target  [basis]`: the file that would feel the change, and the line that says why. */
const step = (label) => ({ distance, edge: e }) => clean(`${distance}  ${e.evidence.path}:${e.evidence.line}  ${e.kind}  ${label(e.to)}  [${e.basis}]${e.typeOnly ? ' type-only' : ''}`);

/** A path the import `base` would have found, had the file been there. */
const wouldBe = (base, file) => file === base || (file.startsWith(`${base}.`) && !file.slice(base.length).includes('/')) || file.startsWith(`${base}/index.`);

/**
 * The impact of a list of changed files. A path that is not in the graph is named, with the imports that still
 * point at it: a deleted file is the change that breaks its importers. Then the exit code is 1, because
 * the answer does not cover every file asked about.
 */
function touched(graph, texts, { depth, budget, dangling }) {
  const nodes = [];
  const absent = [];
  for (const text of texts) {
    const exact = graph.nodes.find((n) => isFile(n) && n.path === text);
    const found = exact ? { node: exact } : texts.length === 1 && !dangling.some((d) => wouldBe(d.base, text)) ? one(graph, text) : { absent: text };
    if (found.refusal) return found.refusal;
    if (found.node) nodes.push(found.node); else absent.push(text);
  }
  const { steps, files, cut } = impact(graph, nodes, { depth });
  const broken = absent.flatMap((file) => dangling.filter((d) => wouldBe(d.base, file)).map((d) => ({ ...d, file })));
  const blind = nodes.filter(unread);
  const head = [
    ...(nodes.length ? [clean(`${files.size} file(s) reached from ${nodes.length === 1 ? nodes[0].path : `${nodes.length} changed files`}`)] : []),
    ...absent.map((file) => clean(`not in the graph (deleted, ignored or not read): ${file}`)),
  ];
  const rows = [...broken.map((d) => clean(`1  ${d.path}:${d.line}  imports  ${d.file}  [target missing]`)), ...steps.map(step(labels(graph)))];
  const notes = [
    ...(blind.length ? [clean(`could not measure: the imports of ${[...new Set(blind.map((n) => ext(n.path)))].join(', ')} files are not read; only what names them by path is listed`)] : []),
    ...(cut ? [`note: stopped at depth ${depth}; files further away are not listed`] : []),
    PROOF, ...caveats(graph, nodes),
  ];
  return { code: blind.length ? 2 : absent.length ? 1 : 0, lines: withinBudget(head, rows, notes, budget), results: { files: [...files].map(labels(graph)).sort(), steps, absent, broken }, notes };
}

function chain(graph, from, to) {
  const a = one(graph, from);
  if (a.refusal) return a.refusal;
  const b = one(graph, to);
  if (b.refusal) return b.refusal;
  const found = shortestPath(graph, a.node, b.node);
  if (!found) return { code: 1, lines: [clean(`no chain of edges from ${a.node.path} to ${b.node.path}`), ...caveats(graph, [a.node, b.node])] };
  return { code: 0, lines: found.length ? found.map((edge, i) => step(labels(graph))({ distance: i + 1, edge })) : ['the same file'], results: found };
}

function stats(graph) {
  const importers = new Map();
  for (const e of graph.edges) if (e.kind === 'imports' && e.to.startsWith('file:')) importers.set(e.to, (importers.get(e.to) ?? new Set()).add(e.from));
  const label = labels(graph);
  const most = [...importers].map(([id, from]) => [label(id), from.size]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 10);
  return {
    code: 0,
    lines: [
      `nodes: ${tally(graph.nodes.map((n) => n.kind))}`,
      `edges: ${tally(graph.edges.map((e) => `${e.kind} [${e.basis}]`))}`,
      `unresolved imports: ${tally(graph.build.unresolved.map((u) => u.reason)) || 'none'}`,
      ...(most.length ? ['imported by the most files:', ...most.map(([p, n]) => clean(`  ${n}  ${p}`))] : []),
      ...caveats(graph),
    ],
    results: { mostImported: most.map(([file, count]) => ({ file, count })) },
  };
}

/** `{ code, lines, results?, notes? }` for one question. `dangling` are the imports whose target is not there. */
export function answer(graph, command, texts, { budget, depth = Infinity, dangling = [] }) {
  if (command === 'stats') return stats(graph);
  if (command === 'path') return chain(graph, texts[0], texts[1]);
  if (command === 'impact') return touched(graph, texts, { depth, budget, dangling });
  if (command === 'find') {
    const hits = match(graph, texts[0]);
    return hits.length ? { code: 0, lines: withinBudget([], hits.map((n) => candidates([n])[0].trim()), [], budget), results: hits } : noMatch(graph, texts[0], null);
  }
  const { node, refusal } = one(graph, texts[0]);
  if (refusal) return refusal;
  if (command === 'outline') return outline(graph, node, budget);
  if (command === 'neighbours') {
    const steps = neighbours(graph, node, Number.isFinite(depth) ? depth : 1);
    const label = labels(graph);
    const rows = steps.map(({ distance, edge: e }) => clean(`${distance}  ${e.evidence.path}:${e.evidence.line}  ${label(e.from)}  ${e.kind}  ${label(e.to)}  [${e.basis}]`));
    const notes = caveats(graph, [node]);
    return { code: 0, lines: withinBudget(rows.length ? [] : [`${clean(node.path)}: no edge`], rows, notes, budget), results: steps, notes };
  }
  return edgesOf(graph, command, node, budget);
}
