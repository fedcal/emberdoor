/**
 * The files that both branches of a merge have changed since they parted, from the objects that the clone has. Read only,
 * and nothing is merged to find out: git would run the merge programs that the project names.
 *
 * `(project, base, head)` answers with the list, or null when git cannot say (a commit that was never fetched, no git).
 */
import { changedSince } from './changed-files.mjs';
import { gitReaderOf } from './git-reader.mjs';

export function createMergeFiles(given, { gitProgram } = {}) {
  return async (project, base, head) => {
    const start = await gitReaderOf(project, given.workbench.describe, gitProgram);
    if (!start) return null;
    const git = start(['-C', project]);
    const [ours, theirs] = await Promise.all([changedSince(git, base, head), changedSince(git, head, base)]);
    if (!ours || !theirs) return null;
    const there = new Set(theirs);
    return ours.filter((file) => there.has(file));
  };
}
