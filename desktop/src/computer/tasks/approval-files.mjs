/**
 * The files of `approval.v1`, one for each answer, beside the analysis and on the same branch (`docs/tasks/<key>/approvals/<n>.json`).
 *
 *   read(project, key)    { state: 'ok', there, here }: the answers on the platform's branch, or on the main one after the merge, and those
 *                         on the branch of this computer. Each is `{ number, name, text }`, in the order of the numbers. `text` is null
 *                         for what is not a plain file that can be read, and `number` for a name that is not a number: both are shown,
 *                         and neither counts. When the main branch has the analysis, `onMain` has the names of
 *                         those of `there` that it has too, with the same text. Any other `state` is why nobody can say
 *   write(project, { key, seen, make, message, author, at, isLocal })
 *                         one more: `{ ok, commit, number }`. `make(number)` gives its text. For a task that is only here it is a commit
 *                         on the branch of this computer. For any other it is a commit after what the platform has, on no branch at
 *                         all, that only `tasks.writes` makes real: an answer is on the platform or nowhere
 *   write(project, { record: { release, number, tip }, text, message, at })
 *                         the answer to a trial, `decisions/<release>/<number>.json` of the delivery record, after its last commit `tip`. The
 *                         record holds no name and no address of who wrote it, so neither does this commit
 *
 *   write(project, { again: true, key, message, author, at })
 *                         the answers that the platform lost, as lost-answers.mjs says: also a commit on no branch
 *
 * `write` reaches the service `approvals` only. It never writes over a file: the number is the one after the highest of both branches.
 */
import { folderOf } from '../../core/tasks/analysis.mjs';
import { pathOfAnswer, RECORD_BRANCH } from '../../core/tasks/github-write-paths.mjs';
import { createBranchWork } from './analysis-branch.mjs';
import { createGitObjects } from './git-objects.mjs';
import { createBringing } from './latest-branches.mjs';
import { createAgain } from './lost-answers.mjs';
import { no } from './git-own.mjs';

const NUMBERED = /^([1-9][0-9]{0,5})\.json$/;
/** An answer with its reason and two hundred points is far below. */
const MAX_BYTES = 64 * 1024;
const MOST = 500;
const PLAIN = ['100644', '100755'];
/** As the delivery plugin signs what it writes there (IDENTITY in its lib/record-git.mjs). */
const NOBODY = Object.freeze({ name: 'emberdoor-delivery', email: '' });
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
    const main = found.onMain.has(key) ? found.main : null;
    const [platform, own, merged] = await git.inOwn(project, (tools) => Promise.all([there, here, main].map((tip) => (tip ? filesAt(tools, tip, folder) : []))));
    if (!platform || !own || !merged) return { state: 'too-many' };
    const isMerged = ({ name, text }) => text !== null && merged.some((one) => one.name === name && one.text === text);
    return { state: 'ok', there: platform, here: own, ...(main && { onMain: platform.filter(isMerged).map(({ name }) => name) }) };
  };
}

/** `startProgram` is for the tests. */
export function createApprovalFiles(given, options) {
  const work = createBranchWork(given, options);
  const read = createReader(work);
  const objects = createGitObjects(given, options);
  const again = createAgain({ work, bring: createBringing(given, options), objects, filesAt });

  async function writeInRecord(project, { record: { release, number, tip }, text, message, at }) {
    const path = pathOfAnswer(release, number);
    return path ? objects.commit({ project, branch: RECORD_BRANCH, expected: tip, movesNothing: true, isNew: true, files: [{ path, text }], message, author: NOBODY, at }) : no('not-allowed', 'bad-change');
  }
  async function write(project, given) { return given.again ? again(project, given) : given.record ? writeInRecord(project, given) : writeAnswer(project, given); }
  async function writeAnswer(project, { key, seen, make, message, author, at, isLocal = false }) {
    work.forget();
    const found = await read(project, key);
    if (found.state !== 'ok') return no('not-allowed', found.state);
    const number = Math.max(0, ...[...found.there, ...found.here].map((file) => file.number ?? 0)) + 1;
    const made = await work.put(project, { key, seen, message, author, at, movesNothing: !isLocal, filesFor: ({ prefix }) => [{ path: `${prefix}${folderOf(key)}/approvals/${number}.json`, text: make(number) }] });
    return made.ok ? { ...made, number } : made;
  }

  return Object.freeze({ read, write: (...one) => given.project.changing(write)(...one) });
}
