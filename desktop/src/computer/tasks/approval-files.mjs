/**
 * The files of `approval.v1`, one for each answer, beside the analysis and on the same branch (`docs/tasks/<key>/approvals/<n>.json`).
 *
 *   read(project, key)    { state: 'ok', there, here }: the answers on the platform's branch, or on the main one after the merge, and those
 *                         on the branch of this computer. Each is `{ number, name, text }`, in the order of the numbers. `text` is null
 *                         for what is not a plain file that can be read, and `number` for a name that is not a number: both are shown,
 *                         and neither counts. Any other `state` is why nobody can say
 *   write(project, { key, seen, make, message, author, at })
 *                         one more, as a commit on the branch of this computer: `{ ok, commit, undo }`. `make(number)` gives its text
 *   write(project, { key, takeAway })
 *                         the commit of an answer that never arrived is taken away, also after a restart: true when it was
 *
 * `write` reaches the service `approvals` only. It never writes over a file: the number is the one after the highest of both branches.
 * `undo` takes that one commit away again, when it is still the last one and was not sent: an answer is on the platform or nowhere.
 */
import { branchOf, folderOf } from '../../core/tasks/analysis.mjs';
import { createBranchWork } from './analysis-branch.mjs';
import { no } from './git-own.mjs';

const NUMBERED = /^([1-9][0-9]{0,5})\.json$/;
/** An answer with its reason and two hundred points is far below. */
const MAX_BYTES = 64 * 1024;
const MOST = 500;
const PLAIN = ['100644', '100755'];
const NONE = Object.freeze({ state: 'ok', there: Object.freeze([]), here: Object.freeze([]) });

/** 10 comes after 9, and what has no number comes first: it is not an answer, and never the last one. */
const inOrder = (files) => files.toSorted((one, other) => (one.number ?? 0) - (other.number ?? 0) || (one.name < other.name ? -1 : 1));

async function filesAt({ own, ask }, tip, folder) {
  const listed = (await ask(['--literal-pathspecs', 'ls-tree', '-z', '-l', '--full-tree', tip, '--', folder])).split('\0').filter(Boolean).map((line) => {
    const [facts, name] = line.split('\t');
    const [mode, , id, size] = facts.split(/ +/);
    return { name: name.slice(folder.length), mode, id, size: Number(size) };
  });
  if (listed.length > MOST) return null;
  const files = await Promise.all(listed.map(async ({ name, mode, id, size }) => {
    const read = PLAIN.includes(mode) && size <= MAX_BYTES ? await own(['cat-file', 'blob', id]) : null;
    const text = read?.code === 0 && Buffer.byteLength(read.stdout) === size && !read.stdout.includes('\uFFFD') ? read.stdout : null;
    return { number: Number(NUMBERED.exec(name)?.[1]) || null, name, text };
  }));
  return inOrder(files);
}

function createReader({ git, known }) {
  return async function read(project, key) {
    const found = await known(project);
    if (found.state === 'no-repository') return NONE;
    if (found.state !== 'ok') return { state: found.state };
    const here = found.here.get(key) ?? null;
    const there = found.there.get(key) ?? (found.onMain.has(key) ? found.main : null);
    if (!here && !there) return NONE;
    const folder = `${found.prefix}${folderOf(key)}/approvals/`;
    const [platform, own] = await git.inOwn(project, (tools) => Promise.all([there, here].map((tip) => (tip ? filesAt(tools, tip, folder) : []))));
    return platform && own ? { state: 'ok', there: platform, here: own } : { state: 'too-many' };
  };
}

/** `startProgram` is for the tests. */
export function createApprovalFiles(given, options) {
  const work = createBranchWork(given, options);
  const read = createReader(work);

  /** Only from the commit that was just made to where the branch was: when somebody moved it meanwhile, nothing happens. */
  const undoing = (project, { key, commit, expected }) => async () => {
    const ref = `refs/heads/${branchOf(key)}`;
    const args = expected ? ['update-ref', '--no-deref', ref, expected, commit] : ['update-ref', '--no-deref', '-d', ref, commit];
    const { code } = await work.git.inOwn(project, ({ theirs }) => theirs(args));
    work.changed();
    return code === 0;
  };

  /** Only the last commit of this computer's branch, only when it has nothing but answers, and only when the platform does not have it. */
  async function takeAway(project, key, commit) {
    const found = await work.known(project);
    if (found.state !== 'ok' || found.here.get(key) !== commit) return false;
    const there = found.there.get(key);
    const names = await work.git.inOwn(project, async ({ own }) => {
      if (there && (await own(['merge-base', '--is-ancestor', commit, there])).code !== 1) return null;
      const [parent, changed] = [await own(['rev-parse', '--verify', '-q', `${commit}^`]), await own(['diff-tree', '--no-commit-id', '--name-only', '-r', '-z', commit])];
      return parent.code === 0 && changed.code === 0 ? { parent: parent.stdout.trim(), changed: changed.stdout.split('\0').filter(Boolean) } : null;
    });
    const folder = `${found.prefix}${folderOf(key)}/approvals/`;
    if (!names?.changed?.length || !names.changed.every((name) => name.startsWith(folder))) return false;
    // A branch that was made only for this answer goes away with it.
    return undoing(project, { key, commit, expected: names.parent === found.main ? null : names.parent })();
  }

  async function write(project, { key, seen, make, message, author, at, takeAway: old }) {
    work.changed();
    if (old) return takeAway(project, key, old);
    const found = await read(project, key);
    if (found.state !== 'ok') return no('not-allowed', found.state);
    const number = Math.max(0, ...[...found.there, ...found.here].map((file) => file.number ?? 0)) + 1;
    const made = await work.put(project, { key, seen, message, author, at, filesFor: ({ prefix }) => [{ path: `${prefix}${folderOf(key)}/approvals/${number}.json`, text: make(number) }] });
    return made.ok ? { ok: true, commit: made.commit, number, undo: given.project.changing(undoing(project, { key, commit: made.commit, expected: made.expected })) } : made;
  }

  return Object.freeze({ read, write: (...one) => given.project.changing(write)(...one) });
}
