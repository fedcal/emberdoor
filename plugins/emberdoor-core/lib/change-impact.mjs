/**
 * change-impact.v1 against git (ROADMAP M15, §4.2): did every file the manifest lists change on this
 * branch, or does it carry a waiver that still holds?
 *
 *   checkImpact(manifest, { root, base, on, links })   { code, failed[], ok[], notes[] }, or throws CouldNotMeasure.
 *   impactCheckCommand(args, { cwd, out })             the script and `emberdoor impact check`: 0, 1 or 2.
 *   impactCommand(args, { cwd, out })                  `emberdoor impact check|links`.
 *
 * WHAT IS COMPARED. Two commits: the one where the branch left its base, and HEAD. The working tree is not
 * read (lib/safe-git.mjs says why), so an edit that is not committed does not count. A file changed
 * when its content did: a new mode is not a change, a deletion is. That a file changed does not say
 * that it changed for the right reason: a person reads that.
 *
 * WHO CITES THE POLICY. For each of `change.files` that changed, every committed file with
 * `policy: <file>@<version>` in it must have changed as well, or be listed with a waiver, whether or not the
 * manifest knew about it.
 *
 * Exit 0: every listed file changed or is waived. 1: one did not. 2: could not measure. The matrix
 * (data/change-links.json) proposes departments. A row can also name the ones a manifest must list (`must`): a
 * pricing change owes five. One left out fails; one with nothing to change says so with a dated waiver.
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { visibleLine } from './printable.mjs';
import { isCalendarDate, loadSchema, oneLine, printable, projectRoot } from './emberdoor.mjs';
import { artifactProblems } from './contract-rules.mjs';
import { readText, why } from './read-whole.mjs';
import { parseJson } from './register-rows.mjs';
import { today } from './registers.mjs';
import { runGit } from './safe-git.mjs';
import { shown } from './write-rules.mjs';

const CONTRACT = 'change-impact.v1';
const SCHEMAS = fileURLToPath(new URL('../schemas/', import.meta.url));
const LINKS = fileURLToPath(new URL('../data/change-links.json', import.meta.url));
const BASES = ['refs/remotes/origin/HEAD', 'refs/remotes/origin/main', 'refs/remotes/origin/master', 'refs/heads/main', 'refs/heads/master'];
/** Room for the names of every file of a large repository. */
const MAX_BUFFER = 256 * 1024 * 1024;
const TIMEOUT_MS = 60_000;
const SHOWN = 100;
const CHECK_USAGE = 'usage: emberdoor impact check <manifest> [--base <branch or commit>] [--on YYYY-MM-DD]';
const USAGE = `${CHECK_USAGE}\n       emberdoor impact links [<event>]`;

export class CouldNotMeasure extends Error {}

export const readLinks = (file = LINKS) => JSON.parse(readText(file));

const git = (root, args) => runGit(root, args, { timeoutMs: TIMEOUT_MS, maxBuffer: MAX_BUFFER });
/** The answer of git, or null when it exits with an error. */
function ask(root, args) {
  try { return git(root, args).trim(); } catch { return null; }
}
const commitOf = (root, name) => ask(root, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${name}^{commit}`]);

/** Where HEAD left the commit `from`, and how many commits ago; null when they have none in common here. */
function left(root, from, head) {
  const start = ask(root, ['merge-base', from, head]);
  return start ? { start, distance: Number(ask(root, ['rev-list', '--count', `${start}..${head}`]) ?? Infinity) } : null;
}

/**
 * The base when none is named: of the main branches here and at origin, the one HEAD left last. The
 * other is behind, and from there the work others merged meanwhile would count as this branch's.
 */
function nearestBase(root, head) {
  const there = BASES.map((name) => ({ name, from: commitOf(root, name) })).filter((b) => b.from);
  if (!there.length) throw new CouldNotMeasure('no main or master branch to compare with: name one with --base');
  const current = ask(root, ['symbolic-ref', '-q', 'HEAD']);
  const others = there.filter((b) => b.name !== current); // on main itself, main is not its own base
  const found = (others.length ? others : there).map((b) => ({ ...b, ...left(root, b.from, head) })).filter((b) => b.start);
  return found.sort((a, b) => a.distance - b.distance)[0] ?? there[0];
}

/** The commit where this branch left its base, and HEAD. */
function range(root, base) {
  if (ask(root, ['rev-parse', '--git-dir']) === null) throw new CouldNotMeasure('git is not installed, or this folder is not in a git repository');
  const head = commitOf(root, 'HEAD');
  if (!head) throw new CouldNotMeasure('this repository has no commit yet');
  const named = base === null ? null : { name: base, from: commitOf(root, base) };
  if (named && !named.from) throw new CouldNotMeasure(`--base ${base} is not a branch or a commit of this repository`);
  const chosen = named ? { ...named, ...left(root, named.from, head) } : nearestBase(root, head);
  const shown = chosen.name.replace(/^refs\/(?:heads|remotes)\//, '');
  if (!chosen.start) throw new CouldNotMeasure(`this branch and ${shown} have no common commit here; in CI, fetch the whole history (fetch-depth: 0)`);
  if (chosen.start === head) throw new CouldNotMeasure(`this branch has no commit that ${shown} does not have, so there is no change to look at`);
  return { start: chosen.start, head, shown };
}

/** The paths whose content differs between two commits, from the root of the repository. */
function changedPaths(root, { start, head }) {
  const fields = git(root, ['diff-tree', '-r', '-z', '--raw', '--no-renames', '--no-abbrev', start, head]).split('\0');
  const changed = new Set();
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const [, , before, after] = fields[i].split(' ');
    if (before !== after) changed.add(fields[i + 1]);
  }
  return changed;
}

/** The files of HEAD that cite `file` as `policy: <file>@<version>`, from the root of the repository. */
function citing(root, file) {
  const literal = file.replace(/[\\.[\]*^$()+?{}|]/g, '\\$&');
  const pattern = `policy:[[:space:]]*["'\`]?${literal}@`;
  try {
    return git(root, ['grep', '--no-recurse-submodules', '-I', '-l', '-z', '--full-name', '-E', '-e', pattern, 'HEAD'])
      .split('\0').filter(Boolean).map((f) => f.replace(/^HEAD:/, ''));
  } catch (err) {
    if (err.status === 1) return []; // nothing found
    throw new CouldNotMeasure(`git could not look for the files that cite ${file}`);
  }
}

const list = (names) => names.join(', ');

/** The departments this event cannot do without, that the manifest does not list. */
function owed(manifest, links) {
  const must = links.events.find((e) => e.id === manifest.change.event)?.must ?? {};
  const listed = new Set(manifest.departments.map((d) => d.department));
  return Object.entries(must).filter(([d]) => !listed.has(d))
    .map(([d, what]) => `${d} is not listed: a "${manifest.change.event}" owes ${what}. List the file, changed or with a dated waiver`);
}

function proposals(manifest, links) {
  const row = links.events.find((e) => e.id === manifest.change.event);
  if (!row) return [`data/change-links.json has no row "${manifest.change.event}", so no department is proposed`];
  const listed = new Set(manifest.departments.map((d) => d.department));
  const missing = row.act.filter((d) => !listed.has(d));
  const asked = row.signal.filter((d) => !listed.has(d));
  return [
    ...(missing.length ? [`the matrix says these departments must act on "${row.id}", and they are not listed: ${list(missing)}`] : []),
    ...(asked.length ? [`it may touch these as well; ask each with a signal.v1: ${list(asked)}`] : []),
  ];
}

export function checkImpact(manifest, { root, base = null, on = today(), links = readLinks() }) {
  const between = range(root, base);
  const prefix = ask(root, ['rev-parse', '--show-prefix']) ?? '';
  const inProject = (full) => (full.startsWith(prefix) ? full.slice(prefix.length) : `/${full}`);
  let changed;
  let files;
  try {
    changed = changedPaths(root, between);
    files = new Set(git(root, ['ls-tree', '-r', '-z', '--name-only', '--full-tree', between.head]).split('\0').filter(Boolean));
  } catch (err) {
    throw new CouldNotMeasure(`git could not compare the two commits (${err.code ?? `exit ${err.status}`})`);
  }
  const absent = (full) => (files.has(full) ? null
    : [...files].some((f) => f.startsWith(`${full}/`)) ? 'is a folder: list the files in it' : 'has not changed, and there is no such file here: check the spelling');

  const failed = owed(manifest, links);
  const ok = [];
  const notes = [];
  const judge = (who, file, waiver) => {
    const full = `${prefix}${file}`;
    if (changed.has(full)) return ok.push(`${who}: ${file} changed`);
    if (waiver && waiver.until >= on) {
      return ok.push(`${who}: ${file} waived until ${waiver.until} by ${waiver.owner}: ${waiver.reason}${files.has(full) ? '' : ' (there is no such file yet)'}`);
    }
    if (waiver) return failed.push(`${who}: ${file} has not changed, and its waiver by ${waiver.owner} ended on ${waiver.until}`);
    return failed.push(`${who}: ${file} ${absent(full) ?? 'has not changed'}`);
  };
  const listed = new Set();
  for (const { department, artefacts } of manifest.departments) {
    for (const a of artefacts) { listed.add(a.path); judge(department, a.path, a.waiver); }
  }
  for (const file of manifest.change.files ?? []) {
    const full = `${prefix}${file}`;
    if (!changed.has(full)) {
      if (absent(full)) failed.push(`the change itself: ${file} ${absent(full)}`);
      else notes.push(`${file} has not changed on this branch, so the files that cite it are not asked for`);
      continue;
    }
    for (const other of citing(root, file)) {
      const own = inProject(other);
      if (listed.has(own) || other === full || changed.has(other)) continue;
      failed.push(`${own} cites ${file}, which changed, and has not changed itself: change it, or list it with a waiver`);
    }
  }
  return { code: failed.length ? 1 : 0, failed, ok, notes: [...notes, ...proposals(manifest, links)], base: between.shown };
}

/** The manifest, valid against its contract. */
function readManifest(file) {
  let text;
  try { text = readText(file); } catch (e) { throw new CouldNotMeasure(`the manifest cannot be read (${why(e)})`); }
  const { doc, error } = parseJson(text.replace(/^\uFEFF/, ''));
  if (error) throw new CouldNotMeasure(`the manifest ${error}`);
  const problems = Array.isArray(doc) ? ['it is a list, and one manifest is one object'] : artifactProblems(CONTRACT, loadSchema(CONTRACT, SCHEMAS), doc);
  if (problems.length) throw new CouldNotMeasure(`the manifest does not satisfy ${CONTRACT}:\n${problems.slice(0, 20).map((p) => `  - ${p}`).join('\n')}`);
  return doc;
}

function parseArgs(args) {
  const o = { file: null, base: null, on: today() };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--base' || a === '--on') {
      const v = args[i += 1];
      if (!v || v.startsWith('-')) return { error: `${a} needs a value` };
      o[a.slice(2)] = v;
    } else if (a.startsWith('-')) return { error: `unknown option ${a}` };
    else if (o.file !== null) return { error: 'one manifest at a time' };
    else o.file = a;
  }
  if (o.file === null) return { error: 'name the manifest' };
  if (!isCalendarDate(o.on)) return { error: '--on takes a day, YYYY-MM-DD' };
  return o;
}

export function impactCheckCommand(args, { cwd = process.cwd(), out = console.log } = {}) {
  const say = (line) => out(printable(shown(line)));
  const o = parseArgs(args);
  if (o.error) { say(`change impact: could not measure: ${visibleLine(o.error)}\n${CHECK_USAGE}`); return 2; }
  try {
    const manifest = readManifest(path.resolve(cwd, o.file));
    const root = fs.realpathSync(projectRoot(cwd));
    const r = checkImpact(manifest, { root, base: o.base, on: o.on });
    const some = (lines, mark) => { for (const l of lines.slice(0, SHOWN)) say(`  ${mark} ${oneLine(l)}`); if (lines.length > SHOWN) say(`  … and ${lines.length - SHOWN} more`); };
    say(`change impact ${manifest.id}: ${manifest.change.event}, compared with ${r.base}${o.on === today() ? '' : `, judged as if it were ${o.on}`}`);
    some(r.failed, 'FAIL');
    some(r.ok, 'ok  ');
    some(r.notes, 'note');
    say(r.code ? `${r.failed.length} to change or to waive. Only commits are compared: an edit that is not committed does not count. Exit 1.`
      : 'Every listed file changed on this branch or carries a waiver. Whether each change is the right one is for a reader. Exit 0.');
    return r.code;
  } catch (err) {
    // Any other error too: left alone it would end the process with 1, which means "a file did not change".
    say(`change impact: could not measure: ${err instanceof CouldNotMeasure ? err.message : oneLine(`${err.name} ${err.code ?? err.message}`)}\nNothing was compared. Exit 2.`);
    return 2;
  }
}

function linksCommand(args, out) {
  const { departments, events } = readLinks();
  if (args.length > 1) { out(USAGE); return 2; }
  if (!args.length) { for (const e of events) out(`${e.id.padEnd(26)} ${e.title}`); return 0; }
  const e = events.find((x) => x.id === args[0]);
  if (!e) { out(visibleLine(`no row "${args[0]}": run \`emberdoor impact links\` for the list`)); return 2; }
  const named = (ids) => ids.map((id) => `${id} (${departments.find((d) => d.id === id).plugin})`).join(', ') || 'none';
  out(`${e.id}: ${e.title}\n  must act: ${named(e.act)}\n${e.must ? `  a manifest fails without: ${Object.entries(e.must).map(([d, what]) => `${d} (${what})`).join(', ')}\n` : ''}  ask with a signal.v1: ${named(e.signal)}`);
  return 0;
}

export function impactCommand([sub, ...args], { cwd = process.cwd(), out = console.log } = {}) {
  if (sub === 'check') return impactCheckCommand(args, { cwd, out });
  if (sub === 'links') return linksCommand(args, out);
  out(USAGE);
  return 2;
}
