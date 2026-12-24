#!/usr/bin/env node
/**
 * graph — what is in this project and what depends on what.
 *
 *   node graph.mjs build [--check] [--show-skipped]
 *   node graph.mjs status
 *   node graph.mjs importers|imports|show|outline <file>
 *   node graph.mjs find <text>
 *   options: --root <dir>  --budget <tokens>  --allow-stale  --json  -- (end of options)
 *
 * Exit codes: 0 answered (status: fresh; build: written) · 1 no match or ambiguous name (status:
 * stale; build --check: the stored graph differs) · 2 could not measure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSettings, CouldNotMeasure } from '../lib/scope.mjs';
import { build, serialise, GRAPH_REL } from '../lib/build.mjs';
import { readGraph, readText, writeGraph } from '../lib/store.mjs';
import { freshness } from '../lib/fresh.mjs';
import { match, suggest, candidates, links, line, withinBudget, clean } from '../lib/query.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COMMANDS = ['build', 'status', 'importers', 'imports', 'show', 'outline', 'find'];
const USAGE = `usage: node graph.mjs <command> [options]
  build [--check] [--show-skipped]   read the tree and write ${GRAPH_REL} (--check writes nothing)
  status                             is the graph fresh, what was left out, what it cannot see
  importers <file>                   files that import the file
  imports <file>                     files and packages the file imports
  show <file>                        every edge into and out of the file
  outline <file>                     headings of a Markdown file, with their line ranges
  find <text>                        files, folders, packages and headings by name
  --root <dir>   --budget <tokens>   --allow-stale   --json
exit 0 answered | 1 no match, ambiguous or stale | 2 could not measure`;

const LISTED = 10;
const some = (list) => list.slice(0, LISTED).map(clean).join(', ') + (list.length > LISTED ? `, … ${list.length - LISTED} more` : '');

function parse(argv) {
  const o = { root: null, budget: null, allowStale: false, json: false, check: false, showSkipped: false, help: false, args: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--') { o.args.push(...argv.slice(i + 1)); break; }
    if (a === '--root' || a === '--budget') {
      const v = argv[i += 1];
      if (v === undefined) throw new CouldNotMeasure(`${a} needs a value`);
      if (a === '--root') o.root = v;
      else if (/^\d+$/.test(v) && Number(v) > 0) o.budget = Number(v);
      else throw new CouldNotMeasure('--budget must be a positive whole number');
    } else if (a === '--allow-stale') o.allowStale = true;
    else if (a === '--json') o.json = true;
    else if (a === '--check') o.check = true;
    else if (a === '--show-skipped') o.showSkipped = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else if (a.startsWith('-')) throw new CouldNotMeasure(`unknown option ${clean(a)}`);
    else o.args.push(a);
  }
  return o;
}

/** Without --root: the nearest folder upwards holding `.foundry` or `.git`, else the current one. */
function projectRoot(given) {
  if (given !== null) return path.resolve(given);
  for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    if (['.foundry', '.git'].some((m) => fs.existsSync(path.join(dir, m)))) return dir;
    if (path.dirname(dir) === dir) return process.cwd();
  }
}

/** An agent may paste this line into a shell, and a folder can be called `$(…)`. */
const quoted = (s) => (/^[^"$`\\!\u0000-\u001f]*$/.test(s) ? `"${s}"` : `'${clean(s).replace(/'/g, "'\\''")}'`);
const buildHint = (root) => `build it with: node ${quoted(path.join(HERE, 'graph.mjs'))} build --root ${quoted(root)}`;

const skippedLine = (skipped) => {
  const reasons = (Array.isArray(skipped) ? skipped : []).filter((s) => s?.count > 0).map((s) => `${s.reason} ${s.count}`);
  return clean(`left out: ${reasons.join(', ') || 'nothing'}`); // the counts of a stored graph are text somebody else wrote
};

function coverage(graph) {
  return [
    ...graph.build.extractors.map((x) => clean(`  ${x.id}: ${x.files} files. Cannot see: ${x.blind}`)),
    ...(graph.build.complete ? [] : [`INCOMPLETE: ${graph.build.errors.length} file(s) an extractor could not read: ${some(graph.build.errors.map((e) => `${e.path} (${e.reason})`))}`]),
  ];
}

function doBuild(root, settings, o, say) {
  const { graph, shown } = build(root, settings);
  const text = serialise(graph);
  if (o.check) {
    const stored = readText(root);
    if (stored === text) { say(`${GRAPH_REL} matches the tree`); return 0; }
    say(stored === null ? `${GRAPH_REL} does not exist` : `${GRAPH_REL} is not what the tree gives`);
    return 1;
  }
  let before = null;
  try { before = readGraph(root); } catch { /* none, or unreadable: this build replaces it */ }
  writeGraph(root, text);
  const hashes = (g) => new Map(g.nodes.filter((n) => n.kind === 'file').map((n) => [n.path, n.sha256]));
  const now = hashes(graph);
  const old = before ? hashes(before) : new Map();
  const added = [...now.keys()].filter((p) => !old.has(p)).length;
  const changed = [...now].filter(([p, h]) => old.has(p) && old.get(p) !== h).length;
  const removed = [...old.keys()].filter((p) => !now.has(p)).length;
  say(`built ${GRAPH_REL}: ${now.size} files, ${graph.nodes.length} nodes, ${graph.edges.length} edges`);
  say(`since the last build: added ${added}, changed ${changed}, removed ${removed}`);
  say(skippedLine(graph.build.skipped));
  if (graph.build.ignoreRules === 'none') say('not a git repository: no ignore rules applied');
  say(`unresolved imports: ${graph.build.unresolved.length}`);
  for (const l of coverage(graph)) say(l);
  if (o.showSkipped) for (const s of shown) say(clean(`  skipped ${s.path} (${s.reason})`));
  return 0;
}

/** Why an importer could be missing from an answer. */
function caveats(graph, command) {
  if (command !== 'importers' && command !== 'imports' && command !== 'show') return [];
  const reasons = new Map();
  for (const u of graph.build.unresolved) reasons.set(u.reason, (reasons.get(u.reason) ?? 0) + 1);
  // Only these can hide an edge to a file that is there; a missing target or a URL cannot.
  const hidden = ['alias', 'computed', 'undeclared', 'unproven', 'workspace'].filter((r) => reasons.has(r)).map((r) => `${reasons.get(r)} ${r}`);
  const blind = graph.nodes.filter((n) => n.kind === 'file' && /\.(?:vue|svelte|astro|html?)$/i.test(n.path)).length;
  const out = graph.build.skipped.filter((s) => ['excluded', 'oversize', 'unreadable'].includes(s.reason) && s.count > 0).map((s) => `${s.reason} ${s.count}`);
  return [
    ...(hidden.length ? [clean(`note: not followed anywhere in the tree: ${hidden.join(', ')} import(s)`)] : []),
    ...(blind ? [`note: ${blind} .vue, .svelte, .astro or HTML file(s) can import and are not read for imports`] : []),
    ...(out.length ? [`note: files not read at all (${out.join(', ')}) are not in this answer`] : []),
    ...(graph.build.complete ? [] : [`note: ${graph.build.errors.length} file(s) could not be read by an extractor (status names them)`]),
  ];
}

function answer(graph, command, text, budget) {
  const finding = command === 'find';
  const kinds = finding ? null : ['file'];
  const hits = match(graph, text, { kinds });
  if (!hits.length) {
    const near = suggest(graph, text, { kinds });
    return { code: 1, lines: [`no ${finding ? 'node' : 'file'} matches "${clean(text)}"`, ...(near.length ? ['nearest in the graph:', ...candidates(near)] : [])] };
  }
  if (finding) {
    const rows = hits.map((n) => `  ${candidates([n])[0].trim()}`);
    return { code: 0, lines: withinBudget([], rows.map((r) => r.trim()), [], budget), results: hits };
  }
  if (hits.length > 1) return { code: 1, lines: [`"${clean(text)}" names ${hits.length} files; say which:`, ...candidates(hits)] };
  const node = hits[0];
  let found;
  if (command === 'importers') found = links(graph, node, 'in', ['imports']);
  else if (command === 'imports') found = links(graph, node, 'out', ['imports']);
  else if (command === 'show') found = [...links(graph, node, 'in'), ...links(graph, node, 'out', ['imports', 'depends-on', 'exports', 'references'])];
  else {
    const headings = links(graph, node, 'out', ['contains']).map((x) => x.other).filter((n) => n.kind === 'heading').sort((a, b) => a.line - b.line);
    const rows = headings.map((n) => clean(`${n.path}:${n.line}-${n.endLine}  heading  ${n.name}`));
    return { code: 0, lines: withinBudget([], rows.length ? rows : [`${clean(node.path)}: no heading`], [], budget), results: headings };
  }
  const head = found.length ? [] : [`${clean(node.path)}: ${command === 'imports' ? 'imports nothing' : command === 'importers' ? 'no file in the graph imports it' : 'no edge'}`];
  const notes = [...(found.length ? [] : ['note: an empty answer covers only what was read; it is not proof that nothing uses the file']), ...caveats(graph, command)];
  return { code: 0, lines: withinBudget(head, found.map(line), notes, budget), results: found.map((x) => x.edge), notes };
}

export function run(argv, print = (s) => process.stdout.write(`${s}\n`)) {
  try {
    const o = parse(argv);
    const [command, text] = o.args;
    if (o.help) { print(USAGE); return 0; }
    if (!COMMANDS.includes(command)) { print(USAGE); return 2; }
    const needsText = command !== 'build' && command !== 'status';
    if ((needsText && text === undefined) || o.args.length > (needsText ? 2 : 1)) { print(USAGE); return 2; }
    const root = projectRoot(o.root);
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new CouldNotMeasure('--root is not a folder');
    const settings = readSettings(root);
    if (command === 'build') return doBuild(root, settings, o, print);

    let stored;
    let storedText;
    try {
      storedText = readText(root);
      stored = readGraph(root, storedText);
    } catch (err) {
      if (!(err instanceof CouldNotMeasure)) throw err;
      throw new CouldNotMeasure(`${err.message}; ${buildHint(root)}`);
    }
    const state = freshness(root, settings, storedText, stored);
    // Answers come from the graph just built. The stored one is used only when asked for, stale.
    const graph = state.fresh ? state.built : stored;
    const moved = [['changed', state.changed], ['added', state.added], ['removed', state.removed], ['extractor updated', state.extractors]]
      .filter(([, l]) => l.length).map(([k, l]) => `${k}: ${some(l)}`);

    if (command === 'status') {
      print(state.fresh ? 'fresh' : 'STALE');
      for (const m of moved) print(m);
      // Counts and blind spots of the tree as it is now, not as the stored file says it was.
      const now = state.built;
      print(`${now.nodes.filter((n) => n.kind === 'file').length} files, ${now.edges.length} edges, ${now.build.unresolved.length} unresolved imports`);
      print(skippedLine(now.build.skipped));
      for (const l of coverage(now)) print(l);
      if (!state.fresh) print(buildHint(root));
      return state.fresh ? 0 : 1;
    }
    if (!state.fresh && !o.allowStale) {
      print(`could not measure: the stored graph is not what the tree gives (${moved.join('; ') || 'no file changed, so the graph file itself differs'})`);
      print(buildHint(root));
      return 2;
    }
    const result = answer(graph, command, text, o.budget ?? settings.queryBudget);
    const stale = state.fresh ? [] : ['STALE: from the stored graph, which was not verified against the tree'];
    // JSON escapes only the first 32 control characters; the others move a cursor all the same.
    const printable = (json) => json.replace(/[\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    if (o.json) print(printable(JSON.stringify({ fresh: state.fresh, code: result.code, results: result.results ?? [], messages: result.results ? (result.notes ?? []) : result.lines })));
    else for (const l of [...stale, ...result.lines]) print(l);
    return state.fresh || !result.results ? result.code : 0;
  } catch (err) {
    const known = err instanceof CouldNotMeasure;
    print(`could not measure: ${clean(known ? err.message : err.code || err.message)}`);
    return 2;
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = run(process.argv.slice(2));
}
