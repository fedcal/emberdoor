/**
 * `emberdoor inventory`: what is in this repository, file by file (ROADMAP M137).
 *
 *   build [--budget <tokens>]   scan every file, write the inventory, print the reading list
 *   status [--all]              is the inventory still true? --all names every file it cannot compare
 *   show [modules|env|reading|files|ignored] [--json]
 *   facts                       does each fact with `source: code` cite an entry of the inventory?
 *
 * Exit codes. build: 0 everything was read, 2 something was not (named; the rest is written and marked
 * not complete) or nothing could be established. status: 0 no file git can compare changed (the others
 * are named), 1 a file changed (named), also when something else was not read, 2 nothing changed and something was
 * not read, no usable inventory, or no git to compare with. show: 0, or 2 when the inventory is not complete (it is printed) or not usable.
 * facts: 0 each one cites an entry, 1 one does not (its id is printed), 2 no inventory or no such fact. A
 * usage error is 2.
 *
 * No message here quotes a file: an error of this program is a name and a reason it wrote itself.
 */
import { activeFacts, config } from '../emberdoor.mjs';
import { safe } from '../scan/safe-text.mjs';
import { CouldNotMeasure } from './files.mjs';
import { CUT, buildInventory, isCompared, scanEntries, mark, SKIPPED } from './build.mjs';
import { NOT_LISTED, ORDER } from './reading-list.mjs';
import { stackFinder } from './stack-seam.mjs';
import { coverage, coverageLines } from './pass.mjs';
import { DEFAULT_COMMITS, readHistory } from './history.mjs';
import { uncitedFacts } from './facts.mjs';
import { readBounded, decode } from '../scan/safe-fs.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { initialised, readInventory, readPass, relOf, writeInventory, writePass } from './store.mjs';

const PROGRAM = 'emberdoor';
const COMMAND = `${PROGRAM} inventory`;
const VIEWS = ['modules', 'interfaces', 'env', 'reading', 'files', 'ignored'];
export const USAGE = `usage: ${COMMAND} build [--budget <tokens>] | status [--all] | show [${VIEWS.join('|')}] [--json] | read [status | next [--count <n>] | done <path>...] | facts | history [--json]
build: 0 everything was read, 2 something could not be read whole (named) or nothing could be established
status: 0 fresh for what git can compare, 1 a file changed or came or went, also when something else was not read, 2 no change found, and no git, no usable inventory, or one that is not complete
show: 0 printed, 2 not complete or none usable
read: 0 the pass is complete, 1 files are still to be read, 2 no usable inventory or no reading list
facts: 0 each fact taken from the code cites an entry, 1 one does not, 2 no usable inventory, no such fact, or a cited file that cannot be read
history: 0 measured, 2 not measured (no git, a shallow clone, or turned off)`;

const SHOWN = 20;
const show = (p) => safe(p, 400);
/** How many files each limit left out, one text for each limit; what no limit explains comes last. */
function leftOutBy(inv) {
  const by = (reason) => inv.counts?.skippedBy?.[reason] ?? 0;
  const cut = inv.failures.filter((f) => f.reason === CUT).length;
  const other = inv.failures.length - by('over-limit') - by('too-large') - cut;
  return [
    [by('over-limit'), `over the limit of ${inv.maxFiles} (inventory.maxFiles) not opened`],
    [by('too-large'), `larger than the limit of ${inv.maxFileBytes} bytes (inventory.maxFileBytes) not read`],
    [cut, 'read, with a list of names cut short'],
    [other, 'or folder that could not be read', 'or folders that could not be read'],
  ].filter(([n]) => n > 0).map(([n, one, many = one]) => `${plural(n, 'file')} ${n === 1 ? one : many}`);
}
/** The first line of a view when something was not read; the lists below it are then short. */
const caveat = (inv) => (inv.partial ? [`Partial: ${leftOutBy(inv).join('; ')}. The figures below count the rest, so they are not complete.`]
  : inv.complete ? [] : [`Not complete: ${plural(inv.failures.length, 'path')} could not be read whole, so what follows may miss something.`]);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const some = (list, line, more) => [...list.slice(0, SHOWN).map(line), ...(list.length > SHOWN ? [`    … and ${list.length - SHOWN} more${more ? `: ${more}` : ''}`] : [])];

function settings(root, args) {
  const raw = config(root).inventory ?? {};
  const read = (key) => {
    if (raw[key] === undefined) return null;
    if (!Number.isInteger(raw[key]) || raw[key] <= 0) throw new CouldNotMeasure(`inventory.${key} in config.json must be a whole number above 0`);
    return raw[key];
  };
  let budget = read('readingBudget');
  const at = args.indexOf('--budget');
  if (at !== -1) {
    if (!/^[1-9]\d{0,11}$/.test(args[at + 1] ?? '')) return { error: '--budget takes a whole number of tokens above 0' };
    budget = Number(args[at + 1]);
  }
  const extra = args.filter((_, i) => at === -1 || (i !== at && i !== at + 1));
  return extra.length ? { error: 'unknown argument' } : { budget, maxFileBytes: read('maxFileBytes') ?? undefined, maxFiles: read('maxFiles') ?? undefined };
}

function readingLines(r, { all = false } = {}) {
  if (r.read === null && !r.files) return [`Reading list: ${r.state}.`];
  if (r.read === null) {
    return [`Reading list: ${r.state}. ${plural(r.files, 'file')} can be read, about ${r.total} tokens (estimated).`,
      `  Set "inventory": { "readingBudget": <tokens> } in config.json, or run ${COMMAND} build --budget <tokens>.`];
  }
  const line = (f) => `    ${show(f.path)}  (${f.reason ?? `about ${f.tokens} tokens, ${f.group}`})`;
  const rows = (list) => (all ? list.map(line) : some(list, line, `${COMMAND} show reading`));
  return [`Reading list: ${plural(r.read.length, 'file')}, about ${r.tokens} of ${r.budget} tokens (estimated). Order: ${ORDER.join(', ')}.`,
    '  Will be read:', ...rows(r.read), `  Will not be read (${r.leftOut.length}):`, ...rows(r.leftOut),
    ...(r.skipped?.length ? [`  Skipped, so not on it (${r.skipped.length}):`, ...rows(r.skipped)] : [])];
}

function moduleLines(inv) {
  if (!inv.modules.length) return ['Modules: the stack is not detected, so no command is suggested.'];
  const fact = (f) => `${show(f.path)}:${f.line}, ${f.basis}`;
  return inv.modules.flatMap((m) => [
    `  ${show(m.path)}${m.name ? `  "${show(m.name.value)}"` : ''}  ${m.stacks.map((s) => `${show(s.id)} (${fact(s)})`).join('; ')}`,
    ...m.entryPoints.map((e) => `    entry point ${show(e.file)} (${fact(e)})`),
    ...(m.missingEntryPoints ?? []).map((e) => `    declared entry point not found in the tree (${show(e.path)}:${e.line})`),
    ...m.commands.map((c) => `    ${c.kind}: script "${show(c.script)}" (${fact(c)})`),
    ...(m.tests.length ? [`    ${plural(m.tests.length, 'test file')}`] : []),
    ...(m.notMeasured ?? []).map((n) => `    not measured: ${show(n)}`),
  ]);
}

function envLines(e) {
  const where = (list, f) => list.map((x) => `${show(x.path)}:${x.line}${f ? ` ${f(x)}` : ''}`).join(', ') || 'nowhere';
  const lines = (title, list) => (list?.length ? [`  ${title}: ${where(list)}`] : []);
  return [
    ...e.variables.map((v) => `  ${show(v.name)}\n    declared: ${where(v.declaredIn, (x) => `(${x.value})`)}\n    read: ${where(v.readIn)}`),
    `  Read and not declared: ${e.undeclared.map(show).join(', ') || 'none'}`,
    `  Declared and not read: ${e.unused.map(show).join(', ') || 'none'}`,
    ...(e.mayBeIncomplete?.length ? [`  Both lists may be incomplete: ${e.mayBeIncomplete.map(show).join('; ')}.`] : []),
    ...lines('Read with a name made at run time', e.dynamicReads), ...lines('Declaration lines not understood', e.malformed), ...lines('Declaration blocks not read', e.unread),
  ];
}

function summary(inv, root) {
  const c = inv.counts;
  const e = inv.environment;
  return [
    `${plural(c.entries, 'file')}: ${c.scanned} scanned, ${c.skipped} skipped (list from ${inv.basis === 'git' ? 'git' : 'the file system: there is no git repository'}).`,
    ...Object.entries(c.skippedBy).map(([reason, n]) => `  skipped ${n}: ${SKIPPED[reason] ?? show(reason)}`),
    ...Object.entries(c.leftOut ?? {}).map(([why, n]) => `  not for the reading list ${n}: ${NOT_LISTED[why] ?? show(why)}`),
    ...(c.partlyUnderstood ? [`${plural(c.partlyUnderstood, 'file')} partly understood: a line gave its number and no name. See: ${COMMAND} show env`] : []),
    `${plural(inv.ignored.length, 'ignored path')}, one line for a whole folder.`,
    `Classes: ${Object.entries(c.classes).map(([k, n]) => `${show(k)} ${n}`).join(', ')}.`,
    `${plural(inv.modules.length, 'module')}, ${plural(inv.modules.reduce((n, m) => n + m.entryPoints.length, 0), 'entry point')}. See: ${COMMAND} show modules`,
    `${plural(e.variables.length, 'environment variable')}, names only: ${e.undeclared.length} read and not declared, ${e.unused.length} declared and not read${e.mayBeIncomplete?.length ? ' (both may be incomplete)' : ''}. See: ${COMMAND} show env`,
    `${plural(c.classes.document ?? 0, 'document')} listed. Existing documents are listed and not converted.`,
    ...(inv.notMeasured ?? []).map((n) => `Not measured: ${show(n)}.`),
    ...(inv.manifestProblems ?? []).map((p) => `Not read as a manifest: ${show(p.path)} ${show(p.reason)}.`),
    `Written to ${relOf(root)}, which git does not track.`,
  ];
}

/** Files over the limit can be many: the first are named here and all of them by `show files`. */
function failureLines(list) {
  const line = (f) => `could-not-measure: ${show(f.path)} ${show(f.reason)}`;
  const over = list.filter((f) => f.reason === SKIPPED['over-limit']);
  return [...list.filter((f) => !over.includes(f)).map(line), ...some(over, line, `${COMMAND} show files`)];
}

function build(root, args, { out, errOut }) {
  const s = settings(root, args);
  if (s.error) { errOut(`${s.error}\n${USAGE}`); return 2; }
  if (!initialised(root)) { errOut(`could-not-measure: this project has no ${PROGRAM} state folder yet; run \`${PROGRAM} init\` first`); return 2; }
  const inv = buildInventory(root, { budget: s.budget, maxFileBytes: s.maxFileBytes, maxFiles: s.maxFiles, stacksIn: stackFinder(config(root)) });
  writeInventory(root, inv);
  out([...caveat(inv), ...summary(inv, root), ...readingLines(inv.reading)].join('\n'));
  if (inv.complete) return 0;
  errOut([...failureLines(inv.failures), `The other entries were written; the inventory is marked ${inv.partial ? 'partial' : 'not complete'}.`].join('\n'));
  return 2;
}

const NOT_OPENED = new Set(['unreadable', 'unusable-name', 'over-limit']);
/**
 * Whether two different marks of a file show a change of it. One that could not be opened, then or now, shows none.
 * One over the limit both times shows its size or another id in git; its date alone is no change.
 */
function isChange(was, is) {
  if ([was, is].some((e) => NOT_OPENED.has(e.reason))) return false;
  if (was.reason !== 'too-large' || is.reason !== 'too-large') return true;
  return was.resized !== is.resized || Boolean(was.id && is.id && was.id !== is.id);
}

/** Tells whether a list of files with these failures may have missed a path: it lies in a folder that was not listed. */
function missedBy(failures) {
  const folders = failures.map((f) => (f.path === '.' ? '' : `${f.path.replace(/\/$/, '')}/`));
  return (rel) => folders.some((dir) => rel.startsWith(dir));
}

/** `{ changed, added, removed }` between an inventory and the tree as it is now, without what was only not read. */
function compare(root, inv) {
  const then = new Map(inv.entries.map((e) => [e.path, e]));
  const changed = [];
  const added = [];
  const now = scanEntries(root, { maxFileBytes: inv.maxFileBytes, maxFiles: inv.maxFiles });
  for (const e of now.entries) {
    if (!then.has(e.path)) added.push(e.path);
    else if (mark(then.get(e.path)) !== mark(e) && isChange(then.get(e.path), e)) changed.push(e.path);
    then.delete(e.path);
  }
  const [missedThen, missedNow] = [missedBy(inv.failures), missedBy(now.failures)];
  return {
    changed, added: added.filter((p) => !missedThen(p)), removed: [...then.keys()].filter((p) => !missedNow(p)), failures: now.failures, noGit: now.basis !== 'git',
    differs: inv.rules !== now.rules.version ? 'it was built with other rules' : inv.basis !== now.basis ? 'git was not there both times' : null,
    uncompared: now.entries.filter((e) => !isCompared(e)).map((e) => e.path),
  };
}

function load(root, errOut) {
  const inv = readInventory(root);
  if (!inv) errOut(`could-not-measure: there is no inventory; run ${COMMAND} build`);
  return inv;
}

function status(root, args, { out, errOut }) {
  const all = args[0] === '--all';
  if (args.length > (all ? 1 : 0)) { errOut(USAGE); return 2; }
  const inv = load(root, errOut);
  if (!inv) return 2;
  const d = compare(root, inv);
  const rows = [...d.changed.map((p) => `changed  ${show(p)}`), ...d.added.map((p) => `added    ${show(p)}`), ...d.removed.map((p) => `removed  ${show(p)}`)];
  if (rows.length) out(rows.join('\n'));
  if (!inv.complete || d.failures.length || d.differs) {
    const why = d.differs ?? 'something could not be read whole';
    errOut([...failureLines(d.failures.length ? d.failures : inv.failures), `could-not-measure: the inventory cannot be trusted as complete, because ${why}; run ${COMMAND} build`].join('\n'));
    // Under other rules, or with git on one side only, a difference is not a change of the file.
    return rows.length && !d.differs ? 1 : 2;
  }
  if (d.noGit) { errOut('could-not-measure: freshness is not measured, because there is no git repository to compare with; only paths that came and went are named'); return rows.length ? 1 : 2; }
  if (rows.length) { out(`The inventory is out of date: ${plural(rows.length, 'file')} differ. Run ${COMMAND} build.`); return 1; }
  const compared = inv.entries.length - d.uncompared.length;
  out(d.uncompared.length === 0 ? `The inventory is fresh: ${plural(compared, 'file')} unchanged.` : [
    `Fresh for the ${plural(compared, 'file')} git can compare.`,
    `Not compared: ${plural(d.uncompared.length, 'file')} with no id of git kept: not committed as they are, or not for the reading list. A change inside them can go unseen:`,
    ...(all ? d.uncompared.map((p) => `    ${show(p)}`) : some(d.uncompared, (p) => `    ${show(p)}`, `${COMMAND} status --all`)),
  ].join('\n'));
  return 0;
}

function view(root, args, { out, errOut }) {
  const json = args.includes('--json');
  const [what = null, ...extra] = args.filter((a) => a !== '--json');
  if (extra.length || (what !== null && !VIEWS.includes(what))) { errOut(USAGE); return 2; }
  const inv = load(root, errOut);
  if (!inv) return 2;
  const code = inv.complete ? 0 : 2;
  if (code) errOut(inv.partial ? caveat(inv)[0] : 'This inventory is not complete: something could not be read whole when it was built.');
  if (json) { out(JSON.stringify(what === null ? inv : { modules: inv.modules, interfaces: inv.interfaces, env: inv.environment, reading: inv.reading, files: inv.entries, ignored: inv.ignored }[what], null, 2)); return code; }
  const lines = {
    modules: () => moduleLines(inv),
    env: () => envLines(inv.environment),
    interfaces: () => [...(inv.interfaces ?? []).map((i) => `  ${show(i.name)}  ${show(i.path)}:${i.line}, ${i.basis}`), ...(inv.notMeasured ?? []).filter((n) => n.startsWith('public interfaces')).map((n) => `  not measured: ${show(n)}`)],
    reading: () => readingLines(inv.reading, { all: true }),
    files: () => inv.entries.map((e) => `${e.state.padEnd(8)} ${show(e.class).padEnd(18)} ${show(e.path)}${e.reason ? `  (${SKIPPED[e.reason] ?? show(e.reason)})` : e.leftOut ? `  (not for the reading list: ${NOT_LISTED[e.leftOut]})` : ''}`),
    ignored: () => inv.ignored.map(show),
  };
  out([...caveat(inv), ...(what === null ? summary(inv, root) : lines[what]())].join('\n'));
  return code;
}

/** The reading pass: where it is, what comes next, and what the reader says it has read. */
function read(root, [what = 'status', ...args], { out, errOut }) {
  const counted = what === 'next' && args.length === 2 && args[0] === '--count' && /^[1-9]\d{0,5}$/.test(args[1]);
  if (!['status', 'next', 'done'].includes(what) || (what === 'done' ? !args.length : args.length && !counted)) { errOut(USAGE); return 2; }
  const inv = load(root, errOut);
  if (!inv) return 2;
  if (!inv.reading.read) { errOut(`could-not-measure: there is no reading list; run ${COMMAND} build --budget <tokens>`); return 2; }
  const marks = new Map(inv.entries.map((e) => [e.path, mark(e)]));
  let done = readPass(root);
  if (what === 'done') {
    const listed = new Set(inv.reading.read.map((f) => f.path));
    const unknown = args.filter((p) => !listed.has(p));
    if (unknown.length) { errOut(`could-not-measure: not on the reading list, so nothing was recorded: ${unknown.map(show).join(', ')}`); return 2; }
    done = { ...done, ...Object.fromEntries(args.map((p) => [p, marks.get(p)])) };
    writePass(root, done);
  }
  const c = coverage(inv, done, marks);
  if (what === 'next') out([`Next to read (${c.left.length} left):`, ...c.left.slice(0, counted ? Number(args[1]) : SHOWN).map((p) => `    ${show(p)}`)].join('\n'));
  else out(coverageLines(c).join('\n'));
  return { complete: 0, 'not measured': 2 }[c.state] ?? 1;
}

/** Each fact somebody took from the tree says where it stands. The text of a fact is not printed. */
function facts(root, args, { out, errOut }) {
  if (args.length) { errOut(USAGE); return 2; }
  const inv = load(root, errOut);
  if (!inv) return 2;
  const taken = activeFacts(root).filter((f) => f.source === 'code');
  if (!taken.length) { errOut('could-not-measure: there is no fact with "source: code" to check'); return 2; }
  const listed = uncitedFacts(taken, inv.entries, lineCounter(root));
  const wrong = listed.filter((w) => !w.unread).length;
  out([...listed.map((w) => `${show(w.id)}  ${show(w.why)}`), `${plural(taken.length, 'fact')} taken from the code, ${wrong} without an entry that holds, ${listed.length - wrong} not checked.`].join('\n'));
  return wrong ? 1 : listed.length ? 2 : 0;
}

function lineCounter(root) {
  const real = fs.realpathSync(root);
  return (rel) => {
    const got = readBounded(path.join(real, rel), real, 4_000_000);
    const text = got.status === 'ok' ? decode(got.buffer) : null;
    return text === null ? null : text.split(/\r?\n/).length - (/\n$/.test(text) ? 1 : 0);
  };
}

function historyLines(h) {
  const list = (rows, line) => (rows.length ? rows.map(line) : ['    none']);
  return [
    `History: ${h.commitsRead} commits read (merges left out, at most ${h.limit}). No author, message or diff is kept.`,
    '  Changed most:', ...list(h.mostChanged, (f) => `    ${show(f.path)}  in ${f.commits} commits`),
    '  Changed together:', ...list(h.changedTogether, (f) => `    ${f.paths.map(show).join(' + ')}  in ${f.commits} commits`),
    `  Commit messages: ${h.convention.following} of ${h.convention.of} follow ${h.convention.name}.`,
    h.releases.medianDaysBetween === null ? `  Release interval: not measured, ${plural(h.releases.tags, 'tag')}.` : `  Release interval: ${h.releases.medianDaysBetween} days, the median between tagged commits (${plural(h.releases.tags, 'tag')}).`,
    '  Documents older than a file they name:', ...list(h.stale.slice(0, SHOWN), (s) => `    ${show(s.document)} (${s.documentCommit}) names ${show(s.path)}, changed in ${s.pathCommit}`),
    ...(h.stale.length > SHOWN ? [`    … and ${h.stale.length - SHOWN} more: ${COMMAND} history --json`] : []),
  ];
}

/** The git history, read again each time: nothing of it is written. */
function history(root, args, { out, errOut }) {
  if (args.some((a) => a !== '--json')) { errOut(USAGE); return 2; }
  const cfg = config(root).inventory ?? {};
  if (cfg.history === false) { errOut('could-not-measure: history not measured, inventory.history is false in the project settings'); return 2; }
  const limit = cfg.historyCommits ?? DEFAULT_COMMITS;
  if (!Number.isInteger(limit) || limit <= 0) throw new CouldNotMeasure('inventory.historyCommits must be a whole number above 0');
  const real = fs.realpathSync(root);
  const inv = readInventory(root) ?? scanEntries(root);
  const readText = (rel) => { const got = readBounded(path.join(real, rel), real, 4_000_000); return got.status === 'ok' ? decode(got.buffer) : null; };
  const h = readHistory(root, { entries: inv.entries, limit, readText });
  out(args.includes('--json') ? JSON.stringify(h, null, 2) : historyLines(h).join('\n'));
  return 0;
}

/** Returns the exit code. A failure of this program is "could not measure", with no text of a file. */
export function inventoryCommand([sub, ...args], { root, out = console.log, errOut = console.error }) {
  const run = { build, status, show: view, read, facts, history }[sub];
  if (!run) { (sub === '--help' ? out : errOut)(USAGE); return sub === '--help' ? 0 : 2; }
  try {
    return run(root, args, { out, errOut });
  } catch (e) {
    errOut(`could-not-measure: ${e instanceof CouldNotMeasure ? show(e.message) : `${COMMAND} stopped (${/^[A-Z_0-9]{1,40}$/.test(e?.code ?? '') ? e.code : 'internal error'}); nothing was established`}`);
    return 2;
  }
}

/** The `emberdoor doctor` line. It does not scan the tree: `status` does. */
export function inventoryCheck(root) {
  try {
    const inv = readInventory(root);
    if (!inv) return { status: 'note', label: `inventory: none; \`${COMMAND} build\` records what is in this repository` };
    if (inv.partial) return { status: 'note', label: `inventory: partial, ${leftOutBy(inv).join('; ')} when it was built` };
    if (!inv.complete) return { status: 'note', label: `inventory: not complete, ${plural(inv.failures.length, 'path')} could not be read whole when it was built` };
    return { status: 'ok', label: `inventory: ${plural(inv.entries.length, 'file')}; \`${COMMAND} status\` says whether it is still true` };
  } catch (e) {
    return { status: 'note', label: `inventory: not usable (${e instanceof CouldNotMeasure ? show(e.message) : 'internal error'})` };
  }
}
