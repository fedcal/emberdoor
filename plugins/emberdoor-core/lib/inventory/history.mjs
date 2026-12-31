/**
 * What the git history of a project shows (ROADMAP M138, REQ-ADOPT-018 to -020). git runs through the
 * kernel's only way to run it, read-only and local. Only paths, short commit ids and numbers leave:
 * no author, no message, no branch or tag name and no line of a diff is ever returned.
 */
import path from 'node:path';
import { runGitWhole } from '../safe-git.mjs';
import { CouldNotMeasure, gitTop } from './files.mjs';

export const DEFAULT_COMMITS = 5000;
const SHOWN = 10;
/** A commit that touches more files than this says nothing about which of them go together. */
const BULK = 30;
const CONVENTIONAL = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]{0,60}\))?!?: \S/;
const PATH_LIKE = /[A-Za-z0-9_.@/-]{3,200}/g;
const DOCUMENT_CLASSES = new Set(['document', 'decision-record', 'agent-instructions']);

const top = (list) => [...list].sort((a, b) => b.commits - a.commits || (String(a.path ?? a.paths) < String(b.path ?? b.paths) ? -1 : 1)).slice(0, SHOWN);

/** The words of a document without what a change of format or style changes. */
const wordsOf = (text) => text.replace(/\]\([^)\n]*\)|<[^<>\n]*>|^\s*(\.\. [a-z-]+::|```|~~~).*$/gm, ' ').match(/[\p{L}\p{N}]+/gu)?.join(' ') ?? '';
const stem = (p) => p.slice(0, p.length - path.posix.extname(p).length);

export function readHistory(root, { entries, limit = DEFAULT_COMMITS, readText }) {
  const folder = gitTop(path.resolve(root));
  if (!folder) throw new CouldNotMeasure('history not measured: there is no git repository');
  const git = (...args) => runGitWhole(folder, ['--no-replace-objects', '-C', root, `--work-tree=${folder}`, '-c', 'core.quotePath=false', ...args], { timeoutMs: 60_000, maxBuffer: 256 * 1024 * 1024 }).output.toString('utf8');
  let log;
  try {
    if (git('rev-parse', '--is-shallow-repository').trim() !== 'false') throw new CouldNotMeasure('history not measured: this is a shallow clone, so most commits are not here');
    log = git('log', '--no-merges', '--no-renames', '--name-only', '--relative', `--max-count=${limit}`, '--format=%x01%h%x02%s', '--abbrev=12');
  } catch (e) {
    throw e instanceof CouldNotMeasure ? e : new CouldNotMeasure('history not measured: git could not read it');
  }
  const commits = log.split('\x01').filter(Boolean).map((block) => {
    const [head, ...files] = block.split('\n');
    const [id, subject = ''] = head.split('\x02');
    return { id, conventional: CONVENTIONAL.test(subject), files: files.filter(Boolean) };
  });
  const present = new Set(entries.map((e) => e.path));
  const count = new Map();
  const pairs = new Map();
  for (const { files } of commits) {
    const here = files.filter((f) => present.has(f)).sort();
    for (const f of here) count.set(f, (count.get(f) ?? 0) + 1);
    if (here.length <= BULK) here.forEach((a, i) => here.slice(i + 1).forEach((b) => pairs.set(`${a}\0${b}`, (pairs.get(`${a}\0${b}`) ?? 0) + 1)));
  }
  const tags = git('for-each-ref', '--format=x', 'refs/tags').split('\n').filter(Boolean).length;
  // The date of the commit a tag names is the date of what was released; the tag can be made later.
  const dates = tags ? git('log', '--no-walk', '--tags', '--format=%ct').split('\n').filter(Boolean).map(Number).sort((a, b) => a - b) : [];
  const gaps = dates.slice(1).map((t, i) => (t - dates[i]) / 86_400).sort((a, b) => a - b);
  const median = gaps.length ? (gaps[Math.floor((gaps.length - 1) / 2)] + gaps[Math.ceil((gaps.length - 1) / 2)]) / 2 : null;
  return {
    commitsRead: commits.length,
    limit,
    mostChanged: top([...count].map(([p, n]) => ({ path: p, commits: n }))),
    changedTogether: top([...pairs].filter(([, n]) => n > 1).map(([k, n]) => ({ paths: k.split('\0'), commits: n }))),
    convention: { name: 'conventional commits', following: commits.filter((c) => c.conventional).length, of: commits.length },
    releases: { tags, medianDaysBetween: median === null ? null : Math.round(median) },
    stale: staleDocuments({ git, commits, entries, readText }),
  };
}

/** The newest commit in which the words of the document changed, or null when it is not in what was read. */
function lastEdit(git, commits, document) {
  const names = new Set(commits.flatMap((c) => c.files).filter((f) => stem(f) === stem(document)));
  const at = (rev, file) => { try { return git('cat-file', 'blob', `${rev}:./${file}`); } catch { return null; } };
  const first = (rev) => { for (const f of [document, ...names]) { const t = at(rev, f); if (t !== null) return t; } return null; };
  for (const c of commits) {
    if (!c.files.some((f) => names.has(f))) continue;
    const after = first(c.id);
    if (after === null) continue;
    const before = first(`${c.id}^`);
    if (before === null || wordsOf(before) !== wordsOf(after)) return c;
  }
  return null;
}

/** `[{ document, documentCommit, path, pathCommit }]`: a document that names a file changed after it. */
function staleDocuments({ git, commits, entries, readText }) {
  const present = new Set(entries.map((e) => e.path));
  const age = new Map(commits.map((c, i) => [c.id, i]));
  const changedAt = new Map();
  for (const c of commits) for (const f of c.files) if (!changedAt.has(f)) changedAt.set(f, c);
  const out = [];
  for (const e of entries.filter((x) => x.state === 'scanned' && DOCUMENT_CLASSES.has(x.class))) {
    const text = readText(e.path);
    if (text === null) continue;
    const dir = path.posix.dirname(e.path);
    const named = new Set((text.match(PATH_LIKE) ?? []).map((t) => t.replace(/\.+$/, ''))
      .filter((t) => t.includes('.') || t.includes('/'))
      .map((t) => (present.has(t) ? t : path.posix.join(dir, t)))
      .filter((t) => t !== e.path && present.has(t) && changedAt.has(t)));
    if (!named.size) continue;
    const edit = lastEdit(git, commits, e.path);
    if (!edit) continue;
    for (const p of [...named].sort()) {
      const changed = changedAt.get(p);
      if (age.get(changed.id) < age.get(edit.id)) out.push({ document: e.path, documentCommit: edit.id, path: p, pathCommit: changed.id });
    }
  }
  return out;
}
