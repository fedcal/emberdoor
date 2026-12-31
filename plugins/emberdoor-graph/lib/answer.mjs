/** Turns a question into the lines of its answer, with a note for everything that could make it incomplete. */
import fs from 'node:fs';
import { match, suggest, candidates, links, line, withinBudget, clean } from './query.mjs';
import { impact, neighbours, shortestPath } from './impact.mjs';
import { HARMLESS, ext } from './concerns.mjs';

const LANGUAGES = JSON.parse(fs.readFileSync(new URL('../data/languages.json', import.meta.url), 'utf8'));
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

/** Only these can hide an edge to a file that is there; a missing target or a URL cannot. */
const HIDING = new Set(['alias', 'ambiguous', 'computed', 'similar-name', 'undeclared', 'unproven', 'unread', 'wildcard', 'workspace']);
const LISTED = 5;
/**
 * The answer when nothing was found. It is never "nothing uses it": with a place that could, exit code 2 and those
 * places; else what was looked at, and what no reading of files can exclude. Both say how to search the text.
 */
function nothing(graph, nodes, what, { places, search }, { before = [], budget }) {
  const files = nodes.map((n) => n.path);
  const name = files.length === 1 ? files[0] : `the ${files.length} changed files`;
  const found = places(files);
  const command = search(files);
  const head = [...before, found.length
    ? `could not measure: no ${what} of ${name} was found, and ${found.length} place(s) that may hold one were not read or not followed:`
    : `no ${what} of ${name} was found in what was read`].map(clean);
  const rows = found.slice(0, LISTED).map((p) => clean(`  ${p.path === null ? 'a path that is not printed' : p.line === null ? p.path : `${p.path}:${p.line}`}  ${p.why}`));
  const notes = [
    ...(found.length > LISTED ? [`  … ${found.length - LISTED} more`] : []),
    found.length ? `next: search the text: ${command}` : `A load by a computed name, configuration or a tool cannot be excluded: before you delete or move ${files.length === 1 ? 'it' : 'them'}, search the text: ${command}`,
    ...caveats(graph, nodes),
  ];
  return { code: found.length ? 2 : 0, lines: withinBudget(head, rows, notes, budget), results: [], notes: [...head, ...rows, ...notes] };
}

/** What could hide an edge from an answer about imports, for the whole tree. */
export function caveats(graph, about = []) {
  const hidden = graph.build.unresolved.map((u) => u.reason).filter((r) => HIDING.has(r));
  const outside = graph.build.unresolved.filter((u) => u.reason === 'not-in-tree').length;
  const blind = graph.nodes.filter((n) => isFile(n) && LANGUAGES.importsNotRead.includes(ext(n.path))).map((n) => ext(n.path));
  const left = graph.build.skipped.filter((s) => !HARMLESS.has(s.reason) && s.count > 0).map((s) => `${s.reason} ${s.count}`);
  return [
    ...(hidden.length ? [`note: not followed anywhere in the tree: ${tally(hidden)} import(s)`] : []),
    ...(outside ? [`note: ${outside} Python or Java import(s) name nothing found in the tree: a library, or a module outside the folders searched`] : []),
    ...(about.some((n) => ext(n.path) === '.java') ? ['note: Java classes of one package use each other without an import, and that use is not seen'] : []),
    ...(blind.length ? [`note: ${blind.length} file(s) can import and are not read for imports (${tally(blind)})`] : []),
    ...(left.length ? [`note: files not read at all (${left.join(', ')}) are not in this answer`] : []),
    ...(graph.build.complete ? [] : [`note: ${graph.build.errors.length} file(s) could not be read, or not to the end, by an extractor (status names them)`]),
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

const OUTWARD = ['imports', 'depends-on', 'exports', 'references'];

function edgesOf(graph, command, node, ask) {
  const found = command === 'importers' ? links(graph, node, 'in', ['imports'])
    : command === 'imports' ? links(graph, node, 'out', ['imports'])
      : [...links(graph, node, 'in'), ...links(graph, node, 'out', OUTWARD)];
  const unseen = unread(node) || (command === 'imports' && LANGUAGES.importsNotRead.includes(ext(node.path)));
  if (command !== 'show' && !found.length && unseen) {
    return { code: 2, lines: [`could not measure: the imports of ${ext(node.path)} files are not read, so nothing is known about ${clean(node.path)}`, `next: search the text: ${ask.search([node.path])}`] };
  }
  if (command === 'imports') return importsOf(graph, node, found, ask.budget);
  if (!found.length) {
    const named = command === 'importers' ? links(graph, node, 'in', ['references', 'exports']).length : 0;
    return nothing(graph, [node], command === 'importers' ? 'import' : 'use', ask, { budget: ask.budget, before: named ? [`${named} other line(s) name it: ask show ${node.path}`] : [] });
  }
  const notes = caveats(graph, [node]);
  return { code: 0, lines: withinBudget([], found.map(line), notes, ask.budget), results: found.map((x) => x.edge), notes };
}

/** What one file imports: only its own gaps count, whatever the rest of the tree is like. */
function importsOf(graph, node, found, budget) {
  const own = graph.build.unresolved.filter((u) => u.path === node.path);
  const errors = graph.build.errors.filter((e) => e.path === node.path);
  const gap = !found.length && (errors.length > 0 || own.some((u) => HIDING.has(u.reason)));
  const notes = [
    ...(gap ? [`could not measure: no import of ${node.path} could be followed, and it has some`] : []),
    ...errors.map((e) => `note: ${node.path} could not be read, or not to the end (${e.reason})`),
    ...(own.length ? [`note: imports of this file with no edge: ${own.slice(0, 20).map((u) => `line ${u.line} ${u.reason}`).join(', ')}${own.length > 20 ? `, … ${own.length - 20} more` : ''}`] : []),
  ].map(clean);
  const head = found.length || gap ? [] : [clean(own.length ? `no import of ${node.path} names a file of the tree` : `no import was found in ${node.path}`)];
  return { code: gap ? 2 : 0, lines: withinBudget(head, found.map(line), notes, budget), results: found.map((x) => x.edge), notes: [...head, ...notes] };
}

function outline(graph, node, budget) {
  const headings = links(graph, node, 'out', ['contains']).map((x) => x.other).filter((n) => n.kind === 'heading').sort((a, b) => a.line - b.line);
  const rows = headings.map((n) => clean(`${n.path}:${n.line}-${n.endLine}  heading  ${n.name}`));
  return { code: 0, lines: withinBudget([], rows.length ? rows : [`no heading was found in ${clean(node.path)}`], [], budget), results: headings };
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
function touched(graph, texts, ask) {
  const { depth, budget, dangling } = ask;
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
  const gone = absent.map((file) => clean(`not in the graph (deleted, ignored or not read): ${file}`));
  if (nodes.length && !files.size && !broken.length && !blind.length) {
    const none = nothing(graph, nodes, 'use', ask, { budget, before: gone });
    return { ...none, code: none.code || (absent.length ? 1 : 0), results: { files: [], steps, absent, broken } };
  }
  const head = [
    ...(nodes.length && files.size ? [clean(`${files.size} file(s) reached from ${nodes.length === 1 ? nodes[0].path : `${nodes.length} changed files`}`)] : []),
    ...gone,
  ];
  const rows = [...broken.map((d) => clean(`1  ${d.path}:${d.line}  imports  ${d.file}  [target missing]`)), ...steps.map(step(labels(graph)))];
  const notes = [
    ...(blind.length ? [clean(`could not measure: the imports of ${[...new Set(blind.map((n) => ext(n.path)))].join(', ')} files are not read; only what names them by path is listed`)] : []),
    ...(cut ? [`note: stopped at depth ${depth}; files further away are not listed`] : []),
    PROOF, ...caveats(graph, nodes),
  ];
  return { code: blind.length ? 2 : absent.length ? 1 : 0, lines: withinBudget(head, rows, notes, budget), results: { files: [...files].map(labels(graph)).sort(), steps, absent, broken }, notes };
}

function chain(graph, from, to, { search }) {
  const a = one(graph, from);
  if (a.refusal) return a.refusal;
  const b = one(graph, to);
  if (b.refusal) return b.refusal;
  const found = shortestPath(graph, a.node, b.node);
  if (!found) {
    return { code: 1, lines: [
      clean(`no chain of edges from ${a.node.path} to ${b.node.path} was found in what was read`),
      `A load by a computed name, configuration or a tool cannot be excluded; to search the text: ${search([b.node.path])}`, ...caveats(graph, [a.node, b.node]),
    ] };
  }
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

/**
 * `{ code, lines, results?, notes? }` for one question. `dangling` are the imports whose target is not there. For an
 * empty answer, `places(files)` lists what could hold an import of them and `search(files)` gives the command to look.
 */
export function answer(graph, command, texts, { budget, depth = Infinity, dangling = [], places = () => [], search = () => '' }) {
  const ask = { budget, depth, dangling, places, search };
  if (command === 'stats') return stats(graph);
  if (command === 'path') return chain(graph, texts[0], texts[1], ask);
  if (command === 'impact') return touched(graph, texts, ask);
  if (command === 'find') {
    const hits = match(graph, texts[0]);
    return hits.length ? { code: 0, lines: withinBudget([], hits.map((n) => candidates([n])[0].trim()), [], budget), results: hits } : noMatch(graph, texts[0], null);
  }
  const { node, refusal } = one(graph, texts[0]);
  if (refusal) return refusal;
  if (command === 'outline') return outline(graph, node, budget);
  if (command === 'neighbours') {
    const steps = neighbours(graph, node, Number.isFinite(depth) ? depth : 1);
    if (!steps.length) return nothing(graph, [node], 'use', ask, { budget });
    const label = labels(graph);
    const rows = steps.map(({ distance, edge: e }) => clean(`${distance}  ${e.evidence.path}:${e.evidence.line}  ${label(e.from)}  ${e.kind}  ${label(e.to)}  [${e.basis}]`));
    const notes = caveats(graph, [node]);
    return { code: 0, lines: withinBudget([], rows, notes, budget), results: steps, notes };
  }
  return edgesOf(graph, command, node, ask);
}
