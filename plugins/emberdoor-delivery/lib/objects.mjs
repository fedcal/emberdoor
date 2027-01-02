/**
 * What commits of this clone hold, for one look, in as few `git cat-file --batch` as there can be. Node standard library only.
 *
 *   openObjects(git) -> {
 *     read(names)              one process for all the names that are not known yet -> Map(name -> { id, type, bytes } | null)
 *     expect(commits)          commits that will be asked about: the next process brings their files too
 *     has(commit)              is it here, and a commit?
 *     fileAt(commit, file)     Buffer | null
 *     hasPath(commit, file)    is anything there, whether it can be read as a file or not? null: git could not read the folders
 *                              on the way, and it says `missing` for what is not there and for what it cannot find
 *   }
 *   filesOf(commit), isCommit(commit)   the names that `read` takes for the files of a group in one commit, and for the commit
 *
 * Every process that is started costs a person time, on Windows much of it. So the files that a delivery needs
 * (lib/tenant-in-git.mjs) are read together, in whichever state folder they are. A commit never changes, so what it
 * holds is kept; that one is not here is not kept, because a fetch can bring it. The memory ends with the look.
 */
import { STATE_DIRS } from './names.mjs';
import { RULES_NAME, TRACKER_NAME } from './group-files.mjs';
import { TENANT_NAME } from './tenant.mjs';

const COMMIT = /^[0-9a-f]{40,64}$/;
/** With the root folder, which says what there is when one of the others cannot be read. */
const GROUP = ['', ...STATE_DIRS.flatMap((dir) => [dir, ...[TENANT_NAME, RULES_NAME, TRACKER_NAME].map((name) => `${dir}/${name}`)])];
export const isCommit = (commit) => `${commit}^{commit}`;
const inCommit = (commit, file) => `${commit}:${file}`;
export const filesOf = (commit) => [isCommit(commit), ...GROUP.map((file) => inCommit(commit, file))];

/** The answers of `git cat-file --batch`, in order: { id, type, bytes }, or null for one that it did not find. */
export function inBatch(out, count) {
  const found = [];
  let at = 0;
  for (let i = 0; i < count; i += 1) {
    const eol = out.indexOf(10, at);
    if (eol < 0) return null;
    const [id, type, size] = out.subarray(at, eol).toString('latin1').split(' ');
    const isFound = /^\d+$/.test(size ?? '');
    found.push(isFound ? { id, type, bytes: out.subarray(eol + 1, eol + 1 + Number(size)) } : null);
    at = isFound ? eol + 1 + Number(size) + 1 : eol + 1;
  }
  return found;
}

/** The names in a folder, from the object that git keeps of it: `<mode> <name>\0<id as bytes>` for each. */
function namesIn({ id, bytes }) {
  const names = new Set();
  for (let at = 0; at < bytes.length;) {
    const end = bytes.indexOf(0, at);
    names.add(bytes.subarray(bytes.indexOf(32, at) + 1, end).toString('utf8'));
    at = end + 1 + id.length / 2;
  }
  return names;
}

export function openObjects(git) {
  const kept = new Map();
  const expected = new Set();

  function read(names) {
    const wanted = [...new Set([...names, ...[...expected].flatMap(filesOf)])].filter((name) => !kept.has(name));
    expected.clear();
    const answers = () => new Map(names.map((name) => [name, kept.get(name) ?? null]));
    if (!wanted.length) return answers();
    const r = git(['cat-file', '--batch'], { input: wanted.map((name) => `${name}\n`).join('') });
    const found = r.ok ? inBatch(r.out, wanted.length) : null;
    if (!found) return answers();
    const here = new Set(wanted.filter((name, i) => found[i]));
    // That a commit has no such path is an answer for good. That a commit is not here is not, and a ref can move.
    wanted.forEach((name, i) => { if (name.includes(':') ? here.has(isCommit(name.slice(0, name.indexOf(':')))) : found[i] && !name.startsWith('refs/')) kept.set(name, found[i]); });
    return new Map([...answers(), ...wanted.map((name, i) => [name, found[i]])]);
  }
  const one = (name, with_ = [name]) => {
    if (!kept.has(name)) read(with_);
    return kept.get(name) ?? null;
  };
  const ofCommit = (commit, file) => one(inCommit(commit, file), [...filesOf(commit), inCommit(commit, file)]);
  function hasPath(commit, file) {
    const slash = file.lastIndexOf('/');
    const parent = file.slice(0, Math.max(slash, 0));
    const folder = ofCommit(commit, parent);
    if (folder) return folder.type === 'tree' && namesIn(folder).has(file.slice(slash + 1));
    // No folder: there is none only when the one above was read and does not name it.
    return parent !== '' && hasPath(commit, parent) === false ? false : null;
  }
  return {
    read,
    expect: (commits) => { for (const c of commits) if (COMMIT.test(c)) expected.add(c); },
    has: (commit) => one(isCommit(commit)) !== null,
    fileAt(commit, file) {
      const found = ofCommit(commit, file);
      return found?.type === 'blob' ? found.bytes : null;
    },
    hasPath,
  };
}
