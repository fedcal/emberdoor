/**
 * The person's choice about the team, `docs/tasks/<key>/team.json` (`task-team.v1`, interface 1.4), on the branch of the
 * analysis. The path is made from the key and from nothing else, so this can write no other file, and no approval.
 * Whoever can push can write the file: it is read as a stranger's, and the program of the plugin checks it again.
 *
 *   read(project, key)     { state: 'absent' | 'found' | 'unreadable' | 'no-repository', saved, commit, tip, analysis }. It
 *                          throws when nobody can say. `analysis` is `{ text, document }` as it is at that `tip`, or null:
 *                          both come from one look, so nobody is shown a team of one version and the file of another
 *                          `fault` of an unreadable one: `text`, `newer` (a format that this app does not know), `other-task`, and
 *                          then `otherTask` is the one it names, or `no-file`: a link or a folder, over which nothing is written
 *   write(project, { key, choice, seen, tip, message, author, at })
 *                          one commit on the branch of this computer: `{ ok }` as `put` of analysis-branch.mjs answers.
 *                          `seen` is the version of the analysis and `tip` the commit that the file was read at: when
 *                          the branch is elsewhere by now, nothing is written: `branch-moved`
 *
 * Who signs it is `author` of analysis-branch.mjs.
 */
import { CommandError } from '../../core/command-error.mjs';
import { SCHEMA } from '../../core/engine/team.mjs';
import { folderOf } from '../../core/tasks/analysis.mjs';
import { createBranchWork } from '../tasks/analysis-branch.mjs';

/** A hundred changes are far below. */
const MAX_BYTES = 64 * 1024;
const PLAIN = ['100644', '100755'];
const NAME = 'team.json';
const LONGEST_KEY = 100;
const UNREADABLE = Object.freeze({ state: 'unreadable', fault: 'text' });
const OTHER_FORMAT = /^task-team\.v\d+$/;

/** `put` compares the analysis before it asks for the files. For the person both are one thing: the branch went on. */
const OTHER_VERSION = 'other-version';
const MOVED = Symbol('the branch moved');
/** Where the file of the branch is read, and where the next commit goes on from. */
const tipOf = (found) => (found.relation === 'behind' ? found.there : found.here ?? found.there ?? found.start);

const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };

/** `startProgram` is for the tests. */
export function createTeamFile(given, options) {
  const work = createBranchWork(given, options);

  async function textAt(project, tip, file) {
    return work.git.inOwn(project, async ({ own, ask }) => {
      const [line] = (await ask(['--literal-pathspecs', 'ls-tree', '-z', '-l', '--full-tree', tip, '--', file])).split('\0').filter(Boolean);
      if (!line) return { state: 'absent' };
      const [mode, , id, size] = line.split('\t')[0].split(/ +/);
      if (!PLAIN.includes(mode)) return { state: 'unreadable', fault: 'no-file' };
      if (Number(size) > MAX_BYTES) return UNREADABLE;
      const { code, stdout } = await own(['cat-file', 'blob', id]);
      return code === 0 ? { state: 'found', text: stdout } : UNREADABLE;
    });
  }

  async function read(project, key) {
    const found = await work.read(project, key);
    if (['absent', 'no-repository'].includes(found.state)) return { state: found.state, saved: null, commit: null, tip: null, analysis: null };
    if (found.state !== 'found') throw new CommandError('team-not-read');
    const tip = tipOf(found);
    const { prefix } = await work.known(project);
    const file = await textAt(project, tip, `${prefix}${folderOf(key)}/${NAME}`);
    const at = { commit: found.commit, tip, analysis: { text: found.text, document: found.document } };
    if (file.state !== 'found') return { ...file, saved: null, ...at };
    const saved = parsed(file.text);
    if (saved?.task === key) return saved.schema === SCHEMA ? { state: 'found', saved, ...at } : { ...UNREADABLE, ...(OTHER_FORMAT.test(saved.schema) ? { fault: 'newer' } : {}), saved: null, ...at };
    if (typeof saved?.task !== 'string' || saved.task === '') return { ...UNREADABLE, saved: null, ...at };
    return { state: 'unreadable', fault: 'other-task', saved: null, otherTask: saved.task.slice(0, LONGEST_KEY), ...at };
  }

  /** `put` asks for the files just before it commits, after its own look at the branch, and moves it from that place only. */
  async function write(project, { key, choice, tip, ...version }) {
    const filesFor = ({ before, prefix }) => {
      if (tipOf(before) !== tip) throw MOVED;
      return [{ path: `${prefix}${folderOf(key)}/${NAME}`, text: `${JSON.stringify(choice, null, 2)}\n` }];
    };
    try {
      const made = await work.put(project, { ...version, key, filesFor });
      return made.detail === OTHER_VERSION ? { ...made, detail: 'branch-moved' } : made;
    } catch (error) {
      if (error === MOVED) return { ok: false, detail: 'branch-moved' };
      throw error;
    }
  }

  return Object.freeze({ read, write: (...one) => given.project.changing(write)(...one) });
}
