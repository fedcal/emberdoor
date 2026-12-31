/** Turns a question into the lines of its answer, with a note for everything that could make it incomplete. */
import fs from 'node:fs';
import { match, suggest, candidates, links, line, withinBudget, clean, titled, estimateTokens, sureness } from './query.mjs';
import { above, folderOf, impact, neighbours, shortestPath } from './impact.mjs';
import { exported } from './export.mjs';
import { doubtful, groupStats, map, report } from './report.mjs';
import { matchesAny } from './glob.mjs';
import { HARMLESS, ext } from './concerns.mjs';
import { WIDE } from './naming.mjs';
import { otherDecision } from './records.mjs';

const LANGUAGES = JSON.parse(fs.readFileSync(new URL('../data/languages.json', import.meta.url), 'utf8'));
const isFile = (n) => n.kind === 'file';
/** By name, as the test tools find them (`tests` in data/languages.json): nothing is opened or run. */
export const isTest = (file) => !LANGUAGES.notCode.includes(ext(file)) && matchesAny(LANGUAGES.tests, file);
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
const HIDING = new Set(['alias', 'ambiguous', 'computed', 'possible', 'similar-name', 'undeclared', 'unproven', 'unread', 'wildcard', 'workspace']);
const LISTED = 5;
const placeRow = (p) => clean(`  ${p.path === null ? 'a path that is not printed' : p.line === null ? p.path : `${p.path}:${p.line}`}  ${p.why}`);
const more = (found) => (found.length > LISTED ? [`  … ${found.length - LISTED} more`] : []);

/** The patterns and names of records that fit one of `files` and too many others to be listed for each. */
const tooWide = (wide, files) => wide.filter((o) => files.some((f) => o.path !== f && matchesAny(o.wide.globs, f)));
const wideNote = (wide, files) => {
  const [first, ...rest] = tooWide(wide, files);
  return first ? [clean(`note: ${rest.length + 1} pattern(s) of records fit ${files.length === 1 ? 'it' : 'them'} and more than ${WIDE} files, such as ${first.wide.word} (${first.path}:${first.line}); report names them`)] : [];
};

/**
 * The answer when nothing was found. It is never "nothing uses it": with a place that could, exit code 2 and those
 * places; else what was looked at, and what no reading of files can exclude. Both say how to search the text.
 */
function nothing(graph, nodes, what, { places, search, wide }, { before = [], budget }) {
  const files = nodes.map((n) => n.path);
  const name = files.length === 1 ? files[0] : `the ${files.length} changed files`;
  const found = [...what === 'use' ? tooWide(wide, files).map((o) => ({ path: o.path, line: o.line, why: `names it with ${o.wide.what} ${o.wide.word}, which fits ${o.wide.count} files` })) : [], ...places(files, what === 'use')];
  const command = search(files);
  const head = [...before, found.length
    ? `could not measure: no ${what} of ${name} was found, and ${found.length} place(s) that may hold one were not read or not followed:`
    : `no ${what} of ${name} was found in what was read`].map(clean);
  const rows = found.slice(0, LISTED).map(placeRow);
  const notes = [...more(found), ...caveats(graph, nodes)];
  const keep = [found.length ? `next: search the text: ${command}` : `A load by a computed name, configuration or a tool cannot be excluded: before you delete or move ${files.length === 1 ? 'it' : 'them'}, search the text: ${command}`];
  return { code: found.length ? 2 : 0, lines: withinBudget(head, rows, notes, budget, keep), results: [], notes: [...head, ...rows, ...notes, ...keep] };
}

/**
 * The possible links as edges, for a walk that may use them: `basis` is `possible`, which no stored graph holds.
 * `ids` is the id of each file.
 */
function possibleEdges(graph, maybe) {
  const ids = new Map(graph.nodes.filter((n) => isFile(n) || n.kind === 'directory').map((n) => [n.path, n.id]));
  return maybe.flatMap((o) => [...o.files, ...o.folders ?? []].map((f) => ({ from: o.source ?? ids.get(o.path), to: ids.get(f), kind: o.kind ?? 'imports', basis: 'possible', why: o.why, evidence: { path: o.path, line: o.line } })));
}

const possibleRow = (o) => clean(`${o.path}:${o.line}  ${o.kind ?? 'imports'}  ${o.record ?? o.to}  [possible: ${o.why}]`);
const holds = (f, file) => f === file || file.startsWith(`${f}/`);
/**
 * The possible links into (`in`) or out of a file, one for each other file, and into it from the words of records:
 * `name` gives the name of a record. `imports` asks for imports only.
 */
const possibleLinks = (maybe, file, direction, { imports = false, name = () => undefined } = {}) => maybe
  .filter((o) => !o.kind || (!imports && (direction === 'in' || o.kind !== 'constrains')))
  .flatMap((o) => [...o.files, ...o.folders ?? []].filter((f) => (direction === 'in' ? holds(f, file) && (f === file || o.folders) : o.path === file))
    .map((to) => ({ path: o.path, line: o.line, to, why: o.why, ...(o.kind ? { kind: o.kind } : {}), ...(o.kind === 'constrains' ? { record: name(o.source) } : {}) })))
  .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line || (a.to < b.to ? -1 : 1)));

/** What could hide an edge from an answer about imports, for the whole tree. */
export function caveats(graph, about = []) {
  const hidden = graph.build.unresolved.map((u) => u.reason).filter((r) => HIDING.has(r));
  const outside = graph.build.unresolved.filter((u) => u.reason === 'not-in-tree').length;
  const blind = graph.nodes.filter((n) => isFile(n) && LANGUAGES.importsNotRead.includes(ext(n.path))).map((n) => ext(n.path));
  const others = graph.nodes.filter((n) => isFile(n) && otherDecision(n.path)).length;
  const left = graph.build.skipped.filter((s) => !HARMLESS.has(s.reason) && s.count > 0).map((s) => `${s.reason} ${s.count}`);
  return [
    ...(hidden.length ? [`note: not followed anywhere in the tree: ${tally(hidden)} import(s)`] : []),
    ...(outside ? [`note: ${outside} Python or Java import(s) name nothing found in the tree: a library, or a module outside the folders searched`] : []),
    ...(about.some((n) => ext(n.path) === '.java') ? ['note: Java classes of one package use each other without an import, and that use is not seen'] : []),
    ...(blind.length ? [`note: ${blind.length} file(s) can import and are not read for imports (${tally(blind)})`] : []),
    ...(others ? [`note: ${others} decision record(s) that are not Markdown are not read as records`] : []),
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

/** The records that name a folder this file lies in and not the file: nearest folder first, each record once. */
function ofFolders(graph, node) {
  const seen = new Set(links(graph, node, 'in', ['constrains']).map((x) => x.edge.from));
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  return above(folderOf(graph), node.id).flatMap((dir) => links(graph, { id: dir }, 'in', ['constrains']).map((x) => ({ ...x, edge: { ...x.edge, through: byId.get(dir).path } })))
    .filter((x) => !seen.has(x.edge.from) && seen.add(x.edge.from));
}

const OUTWARD = ['imports', 'depends-on', 'exports', 'references'];

function edgesOf(graph, command, node, ask) {
  const found = command === 'importers' ? links(graph, node, 'in', ['imports'])
    : command === 'imports' ? links(graph, node, 'out', ['imports'])
      : [...links(graph, node, 'in'), ...ofFolders(graph, node), ...links(graph, node, 'out', OUTWARD)];
  const imports = command !== 'show';
  const sure = new Set(found.map((x) => `${x.edge.from}\0${x.edge.kind}`));
  const possible = [...(command === 'imports' ? [] : possibleLinks(ask.maybe.filter((o) => !o.kind || !sure.has(`${o.source}\0${o.kind}`)), node.path, 'in', { imports, name: names(graph) })), ...(command === 'importers' ? [] : possibleLinks(ask.maybe, node.path, 'out', { imports }))];
  const unseen = unread(node) || (command === 'imports' && LANGUAGES.importsNotRead.includes(ext(node.path)));
  if (command !== 'show' && !found.length && unseen) {
    return { code: 2, lines: [`could not measure: the imports of ${ext(node.path)} files are not read, so nothing is known about ${clean(node.path)}`, `next: search the text: ${ask.search([node.path])}`] };
  }
  if (command === 'imports') return importsOf(graph, node, found, possible, ask.budget);
  if (!found.length && !(command === 'show' && possible.length)) {
    const named = command === 'importers' ? links(graph, node, 'in', ['references', 'exports']).length : 0;
    return nothing(graph, [node], command === 'importers' ? 'import' : 'use', ask, { budget: ask.budget, before: named ? [`${named} other line(s) name it: ask show ${node.path}`] : [] });
  }
  const notes = [...(imports ? [] : wideNote(ask.wide, [node.path])), ...caveats(graph, [node])];
  return { code: 0, lines: withinBudget([], [...found.map(line), ...possible.map(possibleRow)], notes, ask.budget), results: found.map((x) => named(x.edge, names(graph))), possible, notes };
}

/** What one file imports: only its own gaps count, whatever the rest of the tree is like. */
function importsOf(graph, node, found, possible, budget) {
  const own = graph.build.unresolved.filter((u) => u.path === node.path);
  const errors = graph.build.errors.filter((e) => e.path === node.path);
  const gap = !found.length && (errors.length > 0 || own.some((u) => HIDING.has(u.reason)));
  const notes = [
    ...(gap ? [`could not measure: no import of ${node.path} could be followed for certain, and it has some`] : []),
    ...errors.map((e) => `note: ${node.path} could not be read, or not to the end (${e.reason})`),
    ...(own.length ? [`note: imports of this file with no edge: ${own.slice(0, 20).map((u) => `line ${u.line} ${u.reason}`).join(', ')}${own.length > 20 ? `, … ${own.length - 20} more` : ''}`] : []),
  ].map(clean);
  const head = found.length || gap ? [] : [clean(own.length ? `no import of ${node.path} names a file of the tree` : `no import was found in ${node.path}`)];
  return { code: gap ? 2 : 0, lines: withinBudget(head, [...found.map(line), ...possible.map(possibleRow)], notes, budget), results: found.map((x) => x.edge), possible, notes: [...head, ...notes] };
}

function outline(graph, node, budget) {
  const headings = links(graph, node, 'out', ['contains']).map((x) => x.other).filter((n) => n.kind === 'heading').sort((a, b) => a.line - b.line);
  const rows = headings.map((n) => clean(`${n.path}:${n.line}-${n.endLine}  heading  ${n.name}`));
  return { code: 0, lines: withinBudget([], rows.length ? rows : [`no heading was found in ${clean(node.path)}`], [], budget), results: headings };
}

const names = (graph, of = (n) => n.name) => { const by = new Map(graph.nodes.map((n) => [n.id, of(n)])); return (id) => by.get(id); };
const labels = (graph) => { const names = new Map(graph.nodes.map((n) => [n.id, n.path ?? n.name])); return (id) => names.get(id); };
/** `distance  path:line  kind  target  [basis]`: the file that would feel the change, and the line that says why. */
const step = (label, after = '', name = () => '') => ({ distance, edge: e }) => clean(`${distance}  ${e.evidence.path}:${e.evidence.line}  ${e.kind}  ${label(e.to)}  [${e.basis}${e.basis === 'possible' ? `: ${e.why}` : after}]${e.typeOnly ? ' type-only' : ''}${e.kind === 'constrains' ? `  ${name(e.from)}` : isTest(e.evidence.path) ? ' test' : ''}${sureness(e)}`);

/** With the name of the record, which says whether it still holds: the id alone does not. */
const named = (edge, name) => (edge.kind === 'constrains' ? { ...edge, record: name(edge.from) } : edge);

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
    const found = exact ? { node: exact } : texts.length === 1 && !ask.exact && !dangling.some((d) => wouldBe(d.base, text)) ? one(graph, text) : { absent: text };
    if (found.refusal) return found.refusal;
    if (found.node) nodes.push(found.node); else absent.push(text);
  }
  const { steps, files, cut } = impact(graph, nodes, { depth });
  // The same walk with the possible links too. What only it reaches is listed after, and is not counted as reached.
  const wide = ask.maybe.length ? impact({ edges: [...graph.edges, ...possibleEdges(graph, ask.maybe)] }, nodes, { depth }) : { steps: [], files, cut: false };
  const further = wide.steps.filter((x) => !files.has(x.edge.from));
  const broken = absent.flatMap((file) => dangling.filter((d) => wouldBe(d.base, file)).map((d) => ({ ...d, file })));
  const blind = nodes.filter(unread);
  const gone = absent.map((file) => clean(`not in the graph (deleted, ignored or not read): ${file}`));
  if (nodes.length && !files.size && !further.length && !broken.length && !blind.length) {
    const none = nothing(graph, nodes, 'use', ask, { budget, before: gone });
    return { ...none, code: none.code || (absent.length ? 1 : 0), results: { files: [], steps, absent, broken }, further, after: none.notes.slice(gone.length) };
  }
  // A document that names a file does not say who loads it: the changed files nobody imports are asked about as `importers` does.
  const carried = new Set(steps.filter((x) => x.edge.kind === 'imports').map((x) => x.edge.to));
  const alone = nodes.filter((n) => !carried.has(n.id) && !unread(n)).map((n) => n.path);
  const listed = new Set([...steps, ...further].map((x) => `${x.edge.evidence.path}:${x.edge.evidence.line}`));
  const open = alone.length ? ask.places(alone, true).filter((p) => !listed.has(`${p.path}:${p.line}`)) : [];
  // A record that may name the file hides no import: it leaves the answer open only when nothing certain was found.
  const unmeasured = nodes.length > 0 && !carried.size && !broken.length && (open.length > 0 || further.some((x) => x.edge.kind === 'imports') || (further.length > 0 && !steps.length));
  const name = nodes.length === 1 ? nodes[0]?.path : `${nodes.length} changed files`;
  const label = labels(graph);
  const reached = new Set([...files].map(label)); // two records of one document are one file
  const also = new Set([...wide.files].map(label)).size - reached.size;
  const tests = [...reached].filter(isTest).length;
  const head = [
    ...(unmeasured ? [`could not measure: no certain import of ${name} was found`] : []),
    ...(files.size ? [`${reached.size} file(s) reached from ${name}${tests ? `, ${tests} of them tests` : ''}${also ? `, and ${also} possibly` : ''}`] : also ? [`${also} file(s) possibly reached from ${name}`] : []),
  ].map(clean).concat(gone);
  const rows = [
    ...broken.map((d) => clean(`1  ${d.path}:${d.line}  imports  ${d.file}  [target missing]`)),
    ...steps.map(step(label, '', names(graph))), ...further.map(step(label, ', after a possible link', names(graph))),
  ];
  const notes = [
    ...(open.length ? [`${open.length} place(s) that may hold a use of ${alone.length === 1 ? clean(alone[0]) : `the ${alone.length} files no import was found of`} were not read or not followed:`, ...open.slice(0, LISTED).map(placeRow), ...more(open)] : []),
    ...(blind.length ? [clean(`could not measure: the imports of ${[...new Set(blind.map((n) => ext(n.path)))].join(', ')} files are not read; only what names them by path is listed`)] : []),
    ...wideNote(ask.wide, nodes.map((n) => n.path)),
    ...(cut || wide.cut ? [`note: stopped at depth ${depth}; files further away are not listed`] : []),
    ...caveats(graph, nodes),
  ];
  const keep = [PROOF, ...open.length || unmeasured ? [`next: search the text: ${ask.search(alone.length ? alone : nodes.map((n) => n.path))}`] : []];
  return {
    code: blind.length || unmeasured ? 2 : absent.length ? 1 : 0,
    lines: withinBudget(head, rows, notes, budget, keep),
    results: { files: [...reached].sort(), tests: [...reached].filter(isTest).sort(), records: steps.filter((x) => x.edge.kind === 'constrains').map((x) => x.edge.from), steps: steps.map((x) => ({ ...x, edge: named(x.edge, names(graph)) })), absent, broken },
    possible: further.map(({ distance, edge: e }) => named({ distance, path: e.evidence.path, line: e.evidence.line, kind: e.kind, from: e.from, to: label(e.to), basis: e.basis, why: e.why }, names(graph))),
    notes: [...notes, ...keep],
    further,
    after: [...head.slice(0, unmeasured ? 1 : 0), ...notes, ...keep],
  };
}

/**
 * The four lists inside a budget: their lengths first and always, then as many rows of each as fit, the same number for
 * each, so that a long list does not push the others out. What is not listed is counted, by list and in all.
 */
function scopeLines(lists, foot, keep, budget) {
  const all = Object.entries(lists);
  const counts = all.map(([title, l]) => `${title} ${l.length}`).join(', ');
  const made = (most, notes) => {
    const left = all.filter(([, l]) => l.length > most).map(([title, l]) => `${l.length - most} ${title}`);
    return [counts, ...all.flatMap(([title, l]) => (l.length ? [`${title} (${l.length})`, ...l.slice(0, most).map((r) => `  ${r}`), ...(l.length > most ? [`  … ${l.length - most} of ${l.length} not listed`] : [])] : [`${title} (0): none found in what was read`])),
      ...notes, ...(left.length ? [`not listed for the budget of ${budget} tokens: ${left.join(', ')}; ask with a larger --budget`] : []), ...keep];
  };
  if (!budget) return made(Infinity, foot);
  const fits = (lines) => estimateTokens(`${lines.join('\n')}\n`) <= budget;
  const longest = Math.max(...all.map(([, l]) => l.length));
  const most = (notes) => { let n = Math.min(longest, budget); while (n > 0 && !fits(made(n, notes))) n -= 1; return n; };
  const n = most(foot);
  if (n >= Math.min(longest, 5) || !foot.length) return made(n, foot);
  const short = [`… ${foot.length} note(s) omitted`]; // rows say more than notes on the whole tree
  const m = most(short);
  return m > 0 || fits(made(0, short)) ? made(m, short) : [counts, `not listed for the budget of ${budget} tokens: ask with a larger --budget`, ...keep];
}

const NOW = 'note: dependents, tests and records come from the tree as it is now, not from the commits of the range';

/** What a reviewer opens for a list of changed files: they, what depends on them directly, the tests, the records. */
function reviewScope(graph, changed, ask) {
  const { code, results: { steps, absent, broken }, further, after } = touched(graph, changed, { ...ask, depth: 1, budget: undefined, exact: true });
  const row = (x) => step(labels(graph), '', names(graph))(x).replace(/^1 {2}/, '').replace(/ test$/, '');
  const kindOf = (x) => (x.edge.kind === 'constrains' ? 'records' : isTest(x.edge.evidence.path) ? 'tests' : 'dependents');
  const lists = { changed: changed.map((f) => clean(`${f}${absent.includes(f) ? '  not in the graph (deleted, ignored or not read)' : ''}`)), dependents: [], tests: [], records: [] };
  for (const d of broken) lists[isTest(d.path) ? 'tests' : 'dependents'].push(clean(`${d.path}:${d.line}  imports  ${d.file}  [target missing]`));
  for (const x of [...steps, ...further]) lists[kindOf(x)].push(row(x));
  const notes = [...after.filter((l) => l !== PROOF), NOW, ...(ask.below ? ['note: only changes below this folder are listed'] : [])];
  const keep = [PROOF, ...notes.filter((l) => l.includes('search the text: '))];
  return { code, lines: scopeLines(lists, notes.filter((l) => !keep.includes(l)), keep, ask.budget), results: lists, notes: [...notes, PROOF] };
}

function chain(graph, from, to, { search, maybe: all }) {
  const maybe = all.filter((o) => o.kind !== 'constrains'); // a record is no file a chain can start from or pass through
  const a = one(graph, from);
  if (a.refusal) return a.refusal;
  const b = one(graph, to);
  if (b.refusal) return b.refusal;
  const found = shortestPath(graph, a.node, b.node);
  const wide = !found && maybe.length ? shortestPath({ edges: [...graph.edges, ...possibleEdges(graph, maybe)] }, a.node, b.node) : null;
  if (wide) {
    const rows = wide.map((edge, i) => step(labels(graph))({ distance: i + 1, edge }));
    return { code: 2, lines: [clean(`could not measure: no certain chain of edges from ${a.node.path} to ${b.node.path} was found; this one has a possible link:`), ...rows], results: [], possible: wide.map((e) => ({ path: e.evidence.path, line: e.evidence.line, to: labels(graph)(e.to), basis: e.basis })) };
  }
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
 * empty answer, `places(files, uses)` lists what could hold an import of them and `search(files)` gives the command to look.
 * `maybe` are the imports that may be one of some files (lib/resolve.mjs).
 */
export function answer(graph, command, texts, { budget, depth = Infinity, dangling = [], places = () => [], search = () => '', maybe = [], doubts = [], gone = [], below = false, groups = false, onlyMap = false, format }) {
  const ask = { budget, depth, dangling, places, search, maybe: [...maybe, ...doubts.filter((x) => x.files)], wide: doubts.filter((x) => x.wide), below };
  if (command === 'review-scope') return reviewScope(graph, texts, ask);
  if (command === 'stats') return groups ? { code: 0, lines: withinBudget([], groupStats(graph, caveats(graph)), [], budget) } : stats(graph);
  if (command === 'export') return exported(graph, format, groups, [...caveats(graph), ...doubtful(doubts).map((l) => `note: ${l}`)]);
  if (command === 'report') return onlyMap ? map(graph, caveats(graph), budget) : report(graph, { gone, doubts, counts: stats(graph).lines.slice(0, 3), notes: caveats(graph), budget });
  if (command === 'path') return chain(graph, texts[0], texts[1], ask);
  if (command === 'impact') return touched(graph, texts, ask);
  if (command === 'find') {
    const hits = match(graph, texts[0]);
    return hits.length ? { code: 0, lines: withinBudget([], hits.map((n) => candidates([n])[0].trim()), [], budget), results: hits } : noMatch(graph, texts[0], null);
  }
  const { node, refusal } = one(graph, texts[0]);
  if (refusal) return refusal;
  if (node.sha256 === undefined && ['outline', 'imports'].includes(command)) return { code: 2, lines: [clean(`could not measure: ${node.path} is a document from outside, and its text is kept out of the graph`)], results: [] };
  if (command === 'outline') return outline(graph, node, budget);
  if (command === 'neighbours') {
    const steps = neighbours(graph, node, Number.isFinite(depth) ? depth : 1);
    const possible = [...possibleLinks(ask.maybe, node.path, 'in', { name: names(graph) }), ...possibleLinks(ask.maybe, node.path, 'out')];
    if (!steps.length && !possible.length) return nothing(graph, [node], 'use', ask, { budget });
    if (!steps.length) {
      const head = [clean(`could not measure: no certain edge of ${node.path} was found, and ${possible.length} possible:`)];
      const notes = caveats(graph, [node]);
      const keep = [`next: search the text: ${search([node.path])}`];
      return { code: 2, lines: withinBudget(head, possible.map(possibleRow), notes, budget, keep), results: [], possible, notes: [...head, ...notes, ...keep] };
    }
    const label = names(graph, titled);
    const rows = steps.map(({ distance, edge: e }) => clean(`${distance}  ${e.evidence.path}:${e.evidence.line}  ${label(e.from)}  ${e.kind}  ${label(e.to)}  [${e.basis}]${sureness(e)}`));
    const notes = caveats(graph, [node]);
    return { code: 0, lines: withinBudget([], [...rows, ...possible.map(possibleRow)], notes, budget), results: steps, possible, notes };
  }
  return edgesOf(graph, command, node, ask);
}
