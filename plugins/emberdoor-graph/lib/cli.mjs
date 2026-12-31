/**
 * The command line of the graph. `scripts/graph.mjs` runs it alone and `emberdoor graph` through the kernel;
 * both call run() and print the same.
 *
 * Exit codes: 0 answered (status: fresh; build: written) · 1 no match, an ambiguous name, a changed file
 * that is not in the graph (status: stale; build --check: the stored graph differs) · 2 could not measure, and
 * nothing found while a place that may hold a use of the file was not read or not followed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { changedBetween, deadline, readSettings, scan, untrackedByGit, CouldNotMeasure } from './scope.mjs';
import { build, serialise } from './build.mjs';
import { buildIncremental, manifestOf, stampState } from './incremental.mjs';
import { graphRel, readGraph, readText, writeGraph, writeView } from './store.mjs';
import { changes, freshness } from './fresh.mjs';
import { answer, caveats } from './answer.mjs';
import { viewPage } from './view.mjs';
import { concerning, searchNames } from './concerns.mjs';
import { clean } from './query.mjs';
import { onDay } from './records.mjs';
import { doubtful } from './report.mjs';
import { logQuery, queryLog, record } from './metrics.mjs';
import { hasState } from './state-folders.mjs';
import { MORE, runMore } from './more.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'graph.mjs');
/** Each question and how many names it takes. */
const QUESTIONS = { importers: [1, 1], imports: [1, 1], impact: [1, Infinity], show: [1, 1], outline: [1, 1], find: [1, 1], path: [2, 2], neighbours: [1, 1], stats: [0, 0], report: [0, 0], export: [0, 0], 'review-scope': [1, 1] };
/** Options of one question, and which: elsewhere they are refused, not ignored. */
const ONLY = { map: ['report'], groups: ['stats', 'export'], format: ['export'] };
export const USAGE = `emberdoor graph: what is in this project and what depends on what

  importers <file>                   files that import the file
  imports <file>                     files and packages the file imports
  impact <file>... | -               what a change to these files touches, step by step (- reads the
                                     names from standard input: git diff --name-only | ... impact -)
  review-scope <commit>..<commit>    what to open to review it: the changed files, what depends on them
                                     directly, their tests, the records that name them
  path <a> <b>                       one shortest chain of edges from a to b
  neighbours <file> [--depth <n>]    what is within n edges of the file, in either direction (default 1)
  show <file>                        every edge into and out of the file
  outline <file>                     headings of a Markdown file, with their line ranges
  find <text>                        files, folders, packages and headings by name
  stats [--groups]                   counts by kind and basis, and the most imported files; or the groups
  report [--map]                     cycles, the most used files, records that name a missing path; or a
                                     map of the groups and what leads from one to another
  export --format graphml|dot|mermaid|svg [--groups]
                                     the graph as text on standard output
  view                               write one page to open in a browser: the drawing, the folders, a search,
                                     and the same as text; it makes no request (needs a stored graph)
  status                             is the graph fresh, what was left out, what it cannot see
  build [--full] [--check] [--show-skipped]
                                     read the tree and store the graph (--check writes nothing)
  --root <dir>   --budget <tokens, estimated; not with --json>   --depth <n>   --json
  --live         build in memory and answer from that; stores nothing, needs no stored graph
  --allow-stale  answer from the stored graph although the tree changed
  --confidence   a number beside each basis, and who assigned it
  --html         accepted for scripts written for another tool; it does nothing

also, with the command first on the line:
  cypher [--name <project>] [--titles]
                                     the graph as Cypher statements on standard output
  vault <new folder>                 one note per node, linked to each other
  together <folder> <folder>... [--watch] [--every <seconds>]
                                     one graph over several folders, on this machine
  save --question <text> --answer <text> [--file <file>] [--result useful|dead-end], lessons
                                     keep an answer, and what several teach, as memory candidates
  instructions, merge-driver [--remove]
                                     show a change to CLAUDE.md, or to the git settings of this clone, and ask
  revoke [<name>]                    take back a yes you gave for sending
  tools find                         look for the programs below and keep their paths
off until a person turns each on for one destination (graph.outward in the settings), and asked:
  add <address>   check-update   read <file>...   push neo4j|falkordb [--titles]
  schema   export-shortcut <file>
  clone <address> <new folder> [--branch <name>]   tools install whisper [--break-system-packages]
starts a program of yours: transcribe <file> [--model <name>]

support the project: https://github.com/fedcal/emberdoor

exit 0 answered | 1 no match, ambiguous, stale, or a file that is not in the graph | 2 could not measure, which
includes finding nothing while a place that may hold a use of the file was not read or not followed
[matched] on an imports line: the file is certain; on a references line: a text names the file, and no more. [possible]
may be that file, or another, and is not counted as reached.
An empty answer never means that nothing uses the file: search the text before you delete or move it.`;

const LISTED = 10;
const some = (list) => list.slice(0, LISTED).map(clean).join(', ') + (list.length > LISTED ? `, … ${list.length - LISTED} more` : '');
const FLAGS = { '--allow-stale': 'allowStale', '--json': 'json', '--check': 'check', '--full': 'full', '--live': 'live', '--show-skipped': 'showSkipped', '--map': 'map', '--groups': 'groups', '--confidence': 'confidence', '--html': 'html', '--help': 'help', '-h': 'help' };
const VALUES = { '--root': 'root', '--budget': 'budget', '--depth': 'depth', '--format': 'format' };

function parse(argv) {
  const o = { args: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--') { o.args.push(...argv.slice(i + 1)); break; }
    if (Object.hasOwn(VALUES, a)) {
      const v = argv[i += 1];
      if (v === undefined) throw new CouldNotMeasure(`${a} needs a value`);
      if (!['--root', '--format'].includes(a) && !/^[1-9]\d{0,8}$/.test(v)) throw new CouldNotMeasure(`${a} must be a positive whole number`);
      o[VALUES[a]] = ['--root', '--format'].includes(a) ? v : Number(v);
    } else if (Object.hasOwn(FLAGS, a)) o[FLAGS[a]] = true;
    else if (a.startsWith('-') && a !== '-') throw new CouldNotMeasure(`unknown option ${clean(a)}`);
    else o.args.push(a);
  }
  return o;
}

/**
 * Without --root: the nearest folder upwards that holds a state folder or a repository, else the current one.
 * The project root the kernel knows is not used: in a worktree it is the main checkout, with other files.
 */
export function projectRoot(given) {
  if (given !== undefined) return path.resolve(given);
  for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    if (hasState(dir) || fs.existsSync(path.join(dir, '.git'))) return dir;
    if (path.dirname(dir) === dir) return process.cwd();
  }
}

/** A name as the graph writes it: root-relative, with `/`. */
function asPath(root, text) {
  const inside = path.isAbsolute(text) ? path.relative(root, text) : text;
  const posix = path.sep === '\\' ? inside.replaceAll('\\', '/') : inside;
  return posix.replace(/^(?:\.\/)+/, '');
}

/** The names of a question. `-` alone means one name a line on standard input; a quoted git name is refused, not guessed. */
function names(root, args) {
  if (args.length !== 1 || args[0] !== '-') return args.map((a) => asPath(root, a));
  const list = fs.readFileSync(0, 'utf8').split(/\r?\n/).filter(Boolean);
  if (list.some((l) => l.startsWith('"'))) throw new CouldNotMeasure('git quoted a name; list the files with git -c core.quotePath=false');
  return list.map((l) => asPath(root, l));
}

/** An agent may paste this line into a shell, and a folder can be called `$(…)`. */
// eslint-disable-next-line no-control-regex
const quoted = (s) => (/^[^"$`\\!\u0000-\u001f]*$/.test(s) ? `"${s}"` : `'${clean(s).replace(/'/g, "'\\''")}'`);
const buildHint = (root, full = false) => `build it with: node ${quoted(SCRIPT)} build${full ? ' --full' : ''} --root ${quoted(root)}`;

const skippedLine = (skipped, ignored) => `left out: ${[{ reason: 'ignored by git', count: ignored }, ...skipped].filter((s) => s.count > 0).map((s) => `${s.reason} ${s.count}`).join(', ') || 'nothing'}`;

function coverage(graph) {
  return [
    ...graph.build.extractors.map((x) => clean(`  ${x.id}: ${x.files} files. Cannot see: ${x.blind}`)),
    ...(graph.build.complete ? [] : [`INCOMPLETE: ${graph.build.errors.length} file(s) an extractor could not read: ${some(graph.build.errors.map((e) => `${e.path} (${e.reason})`))}`]),
  ];
}

const keyed = (graph) => [new Set(graph?.nodes.map((n) => n.id)), new Set(graph?.edges.map((e) => JSON.stringify(e)))];
const delta = (now, old) => `+${[...now].filter((x) => !old.has(x)).length} -${[...old].filter((x) => !now.has(x)).length}`;

/** Rebuilds in memory and compares: one line, the first path that differs. Writes nothing. */
function check(root, settings, out) {
  const { graph } = build(root, settings);
  const stored = readText(root);
  if (stored === serialise(graph)) { out(`${graphRel(root)} matches the tree`); return 0; }
  let before = null;
  try { before = readGraph(root, stored); } catch { /* absent or not a graph: every file would differ */ }
  const { changed, added, removed } = changes(before, graph);
  const first = before ? [...changed, ...added, ...removed].sort()[0] : undefined;
  out(clean(`${first ?? graphRel(root)}: ${stored === null ? 'there is no stored graph' : 'the stored graph is not what the tree gives'}`));
  return 1;
}

/** A tracked graph is compared in clones, which do not have these files. */
function untrackedNote(root, settings, graph, out) {
  const read = new Set(graph.nodes.filter((n) => n.kind === 'file').map((n) => n.path));
  const extra = untrackedByGit(root, settings.deadlineSeconds).filter((f) => read.has(f));
  if (extra.length) out(clean(`${extra.length} file(s) in this graph are not tracked by git, so \`build --check\` fails in a clone until they are added or ignored: ${some(extra)}`));
}

function doBuild(root, settings, o, out) {
  if (o.check) return check(root, settings, out);
  const made = o.full ? { ...build(root, settings), note: null } : buildIncremental(root, settings);
  const { graph, shown, note } = made;
  const extracted = made.extracted ?? made.parts.size;
  let before = null;
  try { before = readGraph(root); } catch { /* none, or unreadable: this build replaces it */ }
  const text = serialise(graph);
  writeGraph(root, text, { manifest: manifestOf(made, text, settings), artifact: settings.artifact });
  const files = graph.nodes.filter((n) => n.kind === 'file').length;
  if (o.count) record(root, 'graph_build', { files, extracted });
  const { changed, added, removed } = changes(before, graph);
  const [nodes, edges] = keyed(graph);
  const [oldNodes, oldEdges] = keyed(before);
  if (note) out(`${note}: full build`);
  out(`built ${graphRel(root)}: ${files} files, ${graph.nodes.length} nodes, ${graph.edges.length} edges`);
  out(`since the last build: added ${added.length}, changed ${changed.length}, removed ${removed.length}; nodes ${delta(nodes, oldNodes)}, edges ${delta(edges, oldEdges)}; files read again by an extractor: ${extracted}`);
  out(skippedLine(graph.build.skipped, made.ignored));
  if (graph.build.ignoreRules === 'none') out('not a git repository: no ignore rules applied');
  out(`unresolved imports: ${graph.build.unresolved.length}`);
  coverage(graph).forEach((l) => out(l));
  if (settings.artifact === 'tracked') untrackedNote(root, settings, graph, out);
  if (o.showSkipped) for (const s of shown) out(clean(`  skipped ${s.path} (${s.reason})`));
  return 0;
}

/** The stored graph next to the tree as it is now. */
function compare(root, settings) {
  let text;
  let stored;
  try {
    text = readText(root);
    stored = readGraph(root, text);
  } catch (err) {
    if (!(err instanceof CouldNotMeasure)) throw err;
    throw new CouldNotMeasure(`${err.message}; ${buildHint(root)}${hasState(root) ? '' : ', or ask with --live'}`);
  }
  const state = freshness(root, settings, text, stored);
  const moved = [['changed', state.changed], ['added', state.added], ['removed', state.removed], ['extractor updated', state.extractors]]
    .filter(([, l]) => l.length).map(([k, l]) => `${k}: ${some(l)}`);
  // Nothing moved and the bytes differ: the graph itself was edited, and an incremental build would keep the edit.
  return { ...state, stored, moved, hint: buildHint(root, !state.fresh && !moved.length) };
}

function status(root, settings, o, out) {
  const s = compare(root, settings);
  o.seen(s.fresh);
  out(s.fresh ? 'fresh' : 'STALE');
  s.moved.forEach((m) => out(m));
  // Counts and blind spots of the tree as it is now, not as the stored file says it was.
  out(`${s.built.nodes.filter((n) => n.kind === 'file').length} files, ${s.built.edges.length} edges, ${s.built.build.unresolved.length} unresolved imports; tree ${s.built.build.digest.slice(0, 12)}`);
  out(skippedLine(s.built.build.skipped, s.ignored));
  coverage(s.built).forEach((l) => out(l));
  doubtful(s.doubts).forEach((l) => out(l));
  if (!s.fresh) out(s.hint);
  return s.fresh ? 0 : 1;
}

/** For `emberdoor doctor`: whether questions are logged, and where. */
export function logLine(root) {
  const { on, where } = queryLog(root);
  return on ? `query log: ON, in ${where}` : `query log: off. If you turn it on (graph.queryLog), it is ${where}`;
}

/**
 * For `emberdoor doctor`, from the stamp of the last build and not from the tree: `{ state, why, hint }` with state
 * 'absent', 'unchanged' (size and time of the files it lists, and the settings; not files added since), 'stale', 'unknown' (no stamp of this machine) or
 * 'could-not-measure'. Never throws, writes nothing, opens no file of the tree.
 */
export function graphState(root) {
  const hint = buildHint(root);
  try {
    const text = hasState(root) ? readText(root) : null;
    if (text === null) return { state: 'absent', why: '', hint };
    const s = stampState(root, text, readSettings(root));
    if (!s.known || !s.same) readGraph(root, text);
    if (!s.known) return { state: 'unknown', why: 'it was not built on this machine, so nothing says whether the files it lists changed', hint };
    if (!s.same) return { state: 'stale', why: 'the graph file is not the one the last build wrote', hint: buildHint(root, true) };
    if (!s.set) return { state: 'stale', why: 'the graph settings changed since the last build', hint };
    const why = [['changed or touched', s.moved], ['removed', s.gone], ['extractor updated', s.updated]].filter(([, l]) => l.length).map(([k, l]) => `${k}: ${some(l)}`).join('; ');
    return { state: why ? 'stale' : 'unchanged', why, hint };
  } catch (err) {
    return { state: 'could-not-measure', why: clean(err instanceof CouldNotMeasure ? err.message : err.code || err.message), hint };
  }
}

// JSON escapes only the first 32 control characters; the others move a cursor all the same.
const printable = (json) => json.replace(/[\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** The text search an empty answer ends with. */
const searchCommand = (graph, root) => (files) => {
  const names = searchNames(files);
  const words = names.slice(0, 5).map((n) => `-e ${quoted(n)}`).join(' ');
  const left = names.length > 5 ? ` # and ${names.length - 5} more names` : '';
  // With its folder: `git grep` looks below the current one, and the question may have been asked from another.
  return graph.build.ignoreRules === 'git' ? `git -C ${quoted(root)} grep --untracked -nF ${words}${left}` : `grep -rnF ${words} ${quoted(root)}${left}`;
};

/**
 * `--confidence`: a number on every edge that has none, assigned by this program and called so. It is one divided by the
 * number of files that fit, so 1 for an edge; it is no measure of whether the import runs. A model's number stays.
 */
const numbered = (graph) => ({ ...graph, edges: graph.edges.map((e) => (e.confidence ? e : { ...e, confidence: { value: 1, assignedBy: 'program' } })) });
const possibleOnes = (state, o) => (state.fresh ? state.open.filter((x) => x.files) : [])
  .map((x) => (o.confidence ? { ...x, why: `${x.why}; confidence ${Number((1 / x.files.length).toFixed(2))}, assigned by the program: ${x.files.length} file(s) fit` } : x));

/** The names of records read on this day: a fact whose last day is past has expired. The stored graph keeps the date. */
const asOfToday = (graph) => { const today = new Date().toISOString().slice(0, 10); return { ...graph, nodes: graph.nodes.map((n) => (n.kind === 'fact' ? { ...n, name: onDay(n.name, today) } : n)) }; };

/** Says why the stored graph gives no answer. */
function refuseStale(root, state, o, out) {
  if (o.count) record(root, 'graph_stale');
  out(`could not measure: the stored graph is not what the tree gives (${state.moved.join('; ') || 'no file changed, so the graph file itself differs'})`);
  out(state.hint);
  return 2;
}

function view(root, settings, o, out) {
  if (o.live) throw new CouldNotMeasure('view writes its page beside the stored graph, and --live stores nothing');
  const state = compare(root, settings);
  if (!state.fresh && !o.allowStale) return refuseStale(root, state, o, out);
  const graph = asOfToday(state.fresh ? state.built : state.stored);
  const page = viewPage(graph, {
    possible: state.fresh ? state.open.filter((x) => x.files) : [], doubts: state.fresh ? state.doubts : [], limit: settings.viewNodeLimit,
    notes: [...(state.fresh ? doubtful(state.doubts) : ['STALE: from the stored graph, which was not verified against the tree; possible links are not in it']), ...caveats(graph)],
  });
  out(clean(`wrote ${writeView(root, page, settings.artifact)} (${Math.ceil(Buffer.byteLength(page) / 1024)} KB): open it in a browser. It makes no request, and it holds the names of your files`));
  return 0;
}

function ask(root, settings, command, o, out) {
  const range = command === 'review-scope' ? changedBetween(root, o.args[1], settings.deadlineSeconds) : null;
  const texts = range ? range.files : names(root, o.args.slice(1));
  if (!texts.length && (range || command === 'impact')) { out('no changed file'); return 0; }
  const live = o.live ? build(root, settings) : null;
  const state = live ? { fresh: true, built: live.graph, dangling: live.dangling, open: live.open, gone: live.gone, doubts: live.doubts, unopened: live.unopened } : compare(root, settings);
  o.seen(state.fresh);
  if (!state.fresh && !o.allowStale) return refuseStale(root, state, o, out);
  // Answers come from the graph just built. The stored one is used only when asked for, stale.
  const today = asOfToday(state.fresh ? state.built : state.stored);
  const graph = o.confidence ? numbered(today) : today;
  const places = (files, uses) => concerning(files, { graph, uses, open: state.fresh ? state.open : [], unopened: state.unopened, each: (f) => scan(root, settings, f), check: deadline(settings.deadlineSeconds) });
  const result = answer(graph, command, texts, { gone: state.fresh ? state.gone : [], doubts: state.fresh ? state.doubts : [], below: range?.below, groups: o.groups, onlyMap: o.map, format: o.format, places, search: searchCommand(graph, root), maybe: possibleOnes(state, o), budget: o.budget ?? settings.queryBudget, depth: o.depth ?? settings.queryDepth, dangling: state.fresh ? state.dangling : [] });
  if (o.count) {
    record(root, 'graph_lookup', { results: result.lines.length });
    logQuery(root, graph, command, texts, result);
  }
  if (o.json) out(printable(JSON.stringify({ fresh: state.fresh, code: result.code, results: result.results ?? [], possible: result.possible ?? [], messages: [...(o.budget ? ['note: --budget does not shorten --json'] : []), ...(result.results ? (result.notes ?? []) : result.lines)] })));
  else [...(state.fresh ? [] : ['STALE', 'from the stored graph, which was not verified against the tree']), ...result.lines].forEach((l) => out(l));
  return result.code;
}

/** Standard output, for a reader that may stop early (`| head`): the rest is not written, and that is no error. */
function toStdout() {
  if (!process.stdout.listeners('error').includes(stopped)) process.stdout.on('error', stopped);
  return (s) => process.stdout.write(`${s}\n`);
}
const stopped = (err) => { if (err.code !== 'EPIPE') throw err; };

/**
 * An exit code; a promise of one for the commands of lib/more.mjs, which come first on the line.
 * `count: false` writes nothing about the question, and `seen` is told whether the stored graph is fresh: for mcp/server.mjs.
 */
export function run(argv, { out = toStdout(), count = true, seen = () => {}, seam } = {}) {
  if (Object.hasOwn(MORE, argv[0] ?? '') && !argv.includes('--help')) return runMore(argv, { out, projectRoot, seam });
  try {
    const o = { ...parse(argv), count, seen };
    const [command, ...rest] = o.args;
    if (o.help || command === 'help') { out(USAGE); return 0; }
    const [least, most] = Object.hasOwn(QUESTIONS, command ?? '') ? QUESTIONS[command] : ['build', 'status', 'view'].includes(command) ? [0, 0] : [1, 0];
    if (rest.length < least || rest.length > most) { out(USAGE); return 2; }
    for (const [key, where] of Object.entries(ONLY)) if (o[key] !== undefined && !where.includes(command)) throw new CouldNotMeasure(`--${key} is for ${where.join(' and ')}`);
    const root = projectRoot(o.root);
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new CouldNotMeasure('--root is not a folder');
    const settings = readSettings(root);
    if (command === 'build') return doBuild(root, settings, o, out);
    if (command === 'status') return status(root, settings, o, out);
    if (command === 'view') return view(root, settings, o, out);
    return ask(root, settings, command, o, out);
  } catch (err) {
    out(`could not measure: ${clean(err instanceof CouldNotMeasure ? err.message : err.code || err.message)}`);
    return 2;
  }
}
