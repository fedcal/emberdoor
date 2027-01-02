/**
 * The files that differ between `to` and the commit where it left `from`, as `git diff from...to` names them. That command can start a
 * filter and is not run where the project names one, as Git LFS does; these two start nothing.
 *
 * Null when nobody can say: a branch is not there, the two have nothing in common, or git gave no answer.
 */
export async function changedSince(git, from, to, ...more) {
  const parted = await git('merge-base', from, to);
  if (parted.code !== 0) return null;
  const { code, stdout } = await git('diff-tree', '-r', '--name-only', '-z', '--no-renames', ...more, parted.stdout.trim(), to);
  return code === 0 ? stdout.split('\0').filter(Boolean) : null;
}
