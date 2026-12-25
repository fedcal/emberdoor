/**
 * The files that both branches of a merge have changed since they parted, from the objects that the clone has. Read only,
 * and nothing is merged to find out: git would run the merge programs that the project names.
 *
 * `(project, base, head)` answers with the list, or null when git cannot say (a commit that was never fetched, no git).
 */
import { gitReaderOf } from './git-reader.mjs';

export function createMergeFiles(given, { gitProgram } = {}) {
  return async (project, base, head) => {
    const start = await gitReaderOf(project, given.workbench.describe, gitProgram);
    if (!start) return null;
    const git = start(['-C', project]);
    const sides = await Promise.all([[base, head], [head, base]].map(([from, to]) => git('diff', '--name-only', '-z', '--no-renames', '--relative', `${from}...${to}`)));
    if (sides.some(({ code }) => code !== 0)) return null;
    const [ours, theirs] = sides.map(({ stdout }) => stdout.split('\0').filter(Boolean));
    const there = new Set(theirs);
    return ours.filter((file) => there.has(file));
  };
}
