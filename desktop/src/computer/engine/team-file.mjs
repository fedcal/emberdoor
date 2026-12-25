/**
 * The person's choice about the team, `docs/tasks/<key>/team.json` (`task-team.v1`, interface 1.4), on the branch of the
 * analysis. The path is made from the key and from nothing else, so this can write no other file, and no approval.
 * Whoever can push can write the file: it is read as a stranger's, and the program of the plugin checks it again.
 *
 *   read(project, key)     { state: 'absent' | 'found' | 'unreadable', saved, commit }. It throws when nobody can say
 *   write(project, { key, choice, seen, message, author, at })
 *                          one commit on the branch of this computer: `{ ok }` as `put` of analysis-branch.mjs answers
 *   author(project)        who signs it, as git has it, or null
 */
import { CommandError } from '../../core/command-error.mjs';
import { folderOf } from '../../core/tasks/analysis.mjs';
import { createBranchWork } from '../tasks/analysis-branch.mjs';

/** A hundred changes are far below. */
const MAX_BYTES = 64 * 1024;
const PLAIN = ['100644', '100755'];
const NAME = 'team.json';

const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };

/** `startProgram` is for the tests. */
export function createTeamFile(given, options) {
  const work = createBranchWork(given, options);

  async function textAt(project, tip, file) {
    return work.git.inOwn(project, async ({ own, ask }) => {
      const [line] = (await ask(['--literal-pathspecs', 'ls-tree', '-z', '-l', '--full-tree', tip, '--', file])).split('\0').filter(Boolean);
      if (!line) return { state: 'absent' };
      const [mode, , id, size] = line.split('\t')[0].split(/ +/);
      if (!PLAIN.includes(mode) || Number(size) > MAX_BYTES) return { state: 'unreadable' };
      const { code, stdout } = await own(['cat-file', 'blob', id]);
      return code === 0 ? { state: 'found', text: stdout } : { state: 'unreadable' };
    });
  }

  async function read(project, key) {
    const found = await work.read(project, key);
    if (found.state === 'absent') return { state: 'absent', saved: null, commit: null };
    if (found.state !== 'found') throw new CommandError('team-not-read');
    const tip = found.relation === 'behind' ? found.there : found.here ?? found.there ?? found.start;
    const { prefix } = await work.known(project);
    const file = await textAt(project, tip, `${prefix}${folderOf(key)}/${NAME}`);
    if (file.state !== 'found') return { state: file.state, saved: null, commit: found.commit };
    const saved = parsed(file.text);
    return saved?.task === key ? { state: 'found', saved, commit: found.commit } : { state: 'unreadable', saved: null, commit: found.commit };
  }

  const write = (project, { key, choice, ...version }) => work.put(project, {
    ...version, key, filesFor: ({ prefix }) => [{ path: `${prefix}${folderOf(key)}/${NAME}`, text: `${JSON.stringify(choice, null, 2)}\n` }],
  });

  async function author(project) {
    const [name, email] = [await work.asked(project, ['config', '--get', 'user.name']), await work.asked(project, ['config', '--get', 'user.email'])];
    return name?.trim() && email?.trim() ? { name: name.trim(), email: email.trim() } : null;
  }

  return Object.freeze({ read, author, write: (...one) => given.project.changing(write)(...one) });
}
