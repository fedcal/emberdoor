/**
 * Two open tasks that change the same files (REQ-DELIV-032). Node standard library only.
 *
 *   overlapsOf(changes)          [{ id, files }] -> [{ tasks: [a, b], files }]     pure
 *   changesIn(ledger, git)       -> { changes: [{ id, files }], notCompared: [id] }
 *
 * The files are the ones that differ between the last commit that the record holds for a task and the point where it left
 * the main branch, read from this clone. A renamed file counts under both names. Tasks whose commits this clone has
 * not are said, and never taken for tasks that touch nothing. It is a warning about work to come: the first merge makes
 * the other candidate void in any case, because the merged tree is another one.
 */
import { counting } from './history.mjs';
import { BEFORE_MERGE } from './states.mjs';

export function overlapsOf(changes) {
  const sorted = [...changes].sort((a, b) => (a.id < b.id ? -1 : 1));
  return sorted.flatMap((a, i) => sorted.slice(i + 1).map((b) => {
    const others = new Set(b.files);
    return { tasks: [a.id, b.id], files: a.files.filter((f) => others.has(f)).sort() };
  })).filter((o) => o.files.length);
}

/** The last commit of a task and a commit of the main branch of that time, from its steps; null while it has no commit. */
function lastCommit(steps) {
  const step = counting(steps).findLast((s) => s.evidence.some((e) => e.kind === 'commit' || e.kind === 'candidate'));
  const entry = step?.evidence.find((e) => e.kind === 'commit' || e.kind === 'candidate');
  return entry?.commit ? { commit: entry.commit, main: step.actor.tenantFileCommit } : null;
}

function filesBetween(git, { commit, main }) {
  const base = git(['merge-base', main, commit]);
  if (!base.ok) return null;
  const r = git(['diff-tree', '-r', '-z', '--no-renames', '--name-only', base.out.toString('latin1').trim(), commit]);
  return r.ok ? r.out.toString('utf8').split('\0').filter(Boolean) : null;
}

export function changesIn(ledger, git) {
  const open = [...ledger.subjects.task].filter(([, s]) => s.length && BEFORE_MERGE.includes(counting(s).at(-1).to))
    .map(([id, s]) => ({ id, last: lastCommit(s) })).filter((t) => t.last)
    .map(({ id, last }) => ({ id, files: filesBetween(git, last) }));
  return { changes: open.filter((t) => t.files), notCompared: open.filter((t) => !t.files).map((t) => t.id).sort() };
}
