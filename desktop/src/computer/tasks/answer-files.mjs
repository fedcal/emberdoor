/**
 * What a commit has in a folder, and the files of the answers there. For every reader of an analysis and its answers.
 *
 *   listedIn(ask, commit, folder)   `{ name, mode, id, size }` of all that is right in it. **Always with `-z`:** otherwise git puts a name with
 *                                   an accent between quotes, and who looks for it finds nothing. A line that is not understood stops all of it,
 *                                   because what it says could be a withdrawal
 *   filesAt(tools, commit, folder)  the answers, `{ number, name, id, text }` in the order of their numbers, or null when they are too many
 */
import { GitFailed } from './git-own.mjs';

const LINE = /^(\d{6}) (?:blob|tree|commit) ([0-9a-f]{40}|[0-9a-f]{64}) +(\d+|-)\t([\s\S]+)$/;
const NUMBERED = /^([1-9][0-9]{0,5})\.json$/;
/** An answer with its reason and two hundred points is far below. */
const MAX_BYTES = 64 * 1024;
const MOST = 500;
const PLAIN = ['100644', '100755'];

/** 10 comes after 9, and what has no number comes first: it is not an answer, and never the last one. */
const inOrder = (files) => files.toSorted((one, other) => (one.number ?? 0) - (other.number ?? 0) || (one.name < other.name ? -1 : 1));

export async function listedIn(ask, commit, folder) {
  return (await ask(['--literal-pathspecs', 'ls-tree', '-z', '-l', '--full-tree', commit, '--', folder])).split('\0').filter(Boolean).map((line) => {
    const [, mode, id, size, name] = LINE.exec(line) ?? [];
    if (!name?.startsWith(folder)) throw new GitFailed('git listed something that is not understood');
    return { name: name.slice(folder.length), mode, id, size: Number(size) };
  });
}

export async function filesAt({ own, ask }, commit, folder) {
  const listed = await listedIn(ask, commit, folder);
  if (listed.length > MOST) return null;
  const files = await Promise.all(listed.map(async ({ name, mode, id, size }) => {
    const read = PLAIN.includes(mode) && size <= MAX_BYTES ? await own(['cat-file', 'blob', id]) : null;
    const text = read?.code === 0 && Buffer.byteLength(read.stdout) === size && !read.stdout.includes('\uFFFD') ? read.stdout : null;
    return { number: Number(NUMBERED.exec(name)?.[1]) || null, name, id, text };
  }));
  return inOrder(files);
}
