/**
 * Commits made without the working folder, and sent to the platform (T31). git runs nothing of the project for it:
 *
 *   - everything is done in a repository of our own (git-own.mjs), but for two steps
 *   - those two, in the project's own repository, see whether somebody works on the branch, and move that one reference from the
 *     value it is expected to have, with hooks off
 *   - the push goes from our repository to an address that is written here, with the sign-in of the `gh` whose account was
 *     shown. The person's own settings of git could rewrite the address or sign in as somebody else
 *
 * Commits are not signed. What stays: the objects of a commit that was refused remain in the store until git cleans it; a
 * proxy or a certificate that is only in the person's settings of git is not used; and none of this was tried on Windows.
 */
import { isBranch, isSha } from '../../core/tasks/github-write-paths.mjs';
import { createOwnGit, HOOKS_OFF, no, whyNotMove } from './git-own.mjs';
import { ownWriter } from './program.mjs';

/** Less than what the rule for "nothing arrived" allows to one call (SETTLED_MS in core/tasks/write-rules.mjs). */
const PUSH_MS = 60_000;
const MOST_TEXT = 1024 * 1024;
/** Compared here and not by git, whose patterns do not match every byte that a name can hold. */
const REWRITES = /^(?:url\..*\.(?:push)?insteadof|http\.(?:.*\.)?extraheader)$/s;

/** A path inside the repository as git writes it: no way up, nothing of git itself, no character that is not seen. */
const isPath = (name) => typeof name === 'string' && name.length <= 1000 && !/[\\\p{C}]/u.test(name) && name.split('/').every((part) => part !== '' && part !== '.' && part !== '..' && !/^\.git$/i.test(part));
/** `a/b` and `a` for `a/b/c`. */
const foldersOf = (name) => name.split('/').slice(1).map((_, i) => name.split('/').slice(0, i + 1).join('/'));
/** The address can be empty, for a commit that names nobody. */
const isPerson = ({ name, email } = {}) => [name, email].every((text) => typeof text === 'string' && !/[<>\p{C}]/u.test(text)) && name.trim() !== '' && (email === '' || email.trim() !== '');
const isFile = (file) => isPath(file?.path) && (file.text === null || (typeof file.text === 'string' && file.text.isWellFormed() && file.text.length <= MOST_TEXT));
const isGood = ({ branch, files, message, author, at }, from) => isBranch(branch) && isSha(from) && Array.isArray(files) && files.length > 0 && files.every(isFile) && new Set(files.map((file) => file.path)).size === files.length
  && isPerson(author) && typeof message === 'string' && message.trim() !== '' && !Number.isNaN(Date.parse(at));

/**
 * The mode of each file that is there. A link or another repository in its place is not written over, and neither is one that
 * stands where a folder of its path should be: git would put the folder in its place without a word.
 */
async function modesOf(ask, from, files) {
  const above = [...new Set(files.flatMap((file) => foldersOf(file.path)))];
  const listed = (await ask(['ls-tree', '-z', '--full-tree', from, '--', ...files.map((file) => file.path), ...above])).split('\0').filter(Boolean);
  const found = new Map(listed.map((line) => { const [facts, name] = line.split('\t'); return [name, facts.split(' ')[0]]; }));
  const isFree = files.every((file) => [undefined, '100644', '100755'].includes(found.get(file.path))) && above.every((name) => [undefined, '040000'].includes(found.get(name)));
  return isFree ? found : null;
}

async function makeCommit(ask, { from, files, message, author, at, isNew = false }) {
  const modes = await modesOf(ask, from, files);
  if (!modes) return no('not-allowed', 'not-a-file');
  if (isNew && files.some((file) => modes.has(file.path))) return no('changed', 'file-is-there');
  const lines = [];
  for (const { path: name, text } of files) {
    const id = text === null ? null : (await ask(['hash-object', '-w', '--stdin'], { input: text })).trim();
    lines.push(id === null ? `0 ${'0'.repeat(from.length)}\t${name}\0` : `${modes.get(name) ?? '100644'} ${id}\t${name}\0`);
  }
  await ask(['read-tree', from]);
  await ask(['update-index', '-z', '--index-info'], { input: lines.join('') });
  const tree = (await ask(['write-tree'])).trim();
  if (tree === (await ask(['rev-parse', `${from}^{tree}`])).trim()) return no('already-so', 'same-files');
  const who = { GIT_AUTHOR_NAME: author.name, GIT_AUTHOR_EMAIL: author.email, GIT_AUTHOR_DATE: at, GIT_COMMITTER_NAME: author.name, GIT_COMMITTER_EMAIL: author.email, GIT_COMMITTER_DATE: at };
  return { ok: true, commit: (await ask(['commit-tree', tree, '-p', from, '-F', '-'], { input: message, env: who })).trim(), who };
}

/**
 * One commit on a branch of this computer: `{ ok, commit }`. `expected` is where the branch is now, or null for a new one, which
 * starts at `base`. `files` are `{ path, text }`, from the top of the repository, with `text: null` for one that goes away.
 * With `movesNothing` only the commit is made, for `push` to send: no branch of this computer has it, so it is nowhere until then.
 * With `isNew` no file is written over.
 */
async function commit(git, { project, expected, base = null, movesNothing = false, ...given }) {
  const from = expected ?? base;
  if (!isGood(given, from)) return no('not-allowed', 'bad-change');
  const ref = `refs/heads/${given.branch}`;
  return git.inOwn(project, async ({ ask, askTheirs, theirs }) => {
    const wrong = movesNothing ? null : await whyNotMove(askTheirs, ref);
    if (wrong) return wrong;
    const made = await makeCommit(ask, { ...given, from });
    if (!made.ok) return made;
    if (movesNothing) return { ok: true, commit: made.commit };
    // A branch can be another name of the main one: then this branch moves, and not that one.
    const moved = await theirs(['update-ref', '--no-deref', ref, made.commit, expected ?? '0'.repeat(from.length)], { env: made.who });
    return moved.code === 0 ? { ok: true, commit: made.commit } : no('changed', 'branch-moved');
  });
}

/**
 * Why `tip` cannot be sent after `from`, or null when it is exactly one commit whose only parent is `from`. The page shows the
 * difference between the two: what an earlier commit added and a later one took away would be sent, and seen by nobody.
 */
async function whyNotNext(own, from, tip) {
  if ((await own(['merge-base', '--is-ancestor', from, tip])).code !== 0) return no('changed', 'not-after');
  const { code, stdout } = await own(['rev-list', '--no-walk', '--parents', tip]);
  return code === 0 && stdout.trim() === `${tip} ${from}` ? null : no('not-allowed', 'not-one-commit');
}

/** `{ status, mode, path }` of each file that is another, with the letter of git: `A` for a new one. */
function changesOf(raw) {
  const parts = raw.split('\0').filter(Boolean);
  return Array.from({ length: parts.length / 2 }, (_, i) => { const [, mode, , , status] = parts[2 * i].split(' '); return { status, mode, path: parts[2 * i + 1] }; });
}

/** What the one commit after `from` has: who made it and wrote it, what it says, every changed line, and which files. */
const between = (git, { project, from, commit: tip }) => git.inOwn(project, async ({ own, ask }) => {
  const wrong = await whyNotNext(own, from, tip);
  if (wrong) return wrong;
  const [people, message] = [await ask(['log', '-1', '--format=%an <%ae>%n%cn <%ce>', tip]), await ask(['log', '-1', '--format=%B', tip])];
  const plain = ['--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', '--text'];
  const difference = await ask(['-c', 'core.quotePath=false', 'diff-tree', '-r', '-p', '--full-index', ...plain, from, tip]);
  if (difference.length > MOST_TEXT) return no('too-large');
  const changes = changesOf(await ask(['diff-tree', '-r', '-z', '--raw', '--no-abbrev', '--no-renames', from, tip]));
  return { ok: true, commits: 1, changes, authors: [...new Set(people.trim().split('\n'))].join('\n'), message: message.trim(), difference: difference.trimEnd() };
});

/** What git printed for our one reference: `!` with a reason is a no, and the other marks a yes. */
function pushed({ code, stdout, stderr, program }) {
  if (program === null) return { arrived: 'never', reason: 'program-missing' };
  const line = stdout.split('\n').map((one) => one.split('\t')).find(([mark, names]) => mark.length === 1 && names?.includes(':refs/heads/'));
  if (code === null || !line) return { arrived: 'unknown', reason: 'no-network', detail: 'no-answer' };
  const [mark, , said = ''] = line;
  if (mark !== '!') return code === 0 ? { arrived: 'yes' } : { arrived: 'unknown', reason: 'unexpected-answer' };
  if (/^\[rejected\]/.test(said)) return { arrived: 'refused', reason: 'changed', detail: 'branch-moved' };
  if (/^\[remote rejected\]/.test(said)) return { arrived: 'refused', reason: 'not-allowed', detail: /verified signature/i.test(`${said}${stderr}`) ? 'needs-signature' : 'platform-refused' };
  return { arrived: 'unknown', reason: 'unexpected-answer' };
}

/** The sign-in of the same `gh` that made the other calls, and no other one: an empty entry forgets those of the system. */
function signInWith(program) {
  return program === null || program.includes("'") ? null : ['-c', 'credential.helper=', '-c', `credential.helper=!'${program}' auth git-credential`];
}
const never = ({ reason, detail }) => ({ arrived: 'never', reason, ...(detail ? { detail } : {}) });

/**
 * Sends one commit on one branch, only from where the branch is expected to be, or from `base` for a new one: the commit that the
 * platform has already. `{ arrived, reason, detail }`, as core/tasks/github-answer.mjs says it.
 */
async function push({ git, gh, addressOf, protocol }, { project, place, login, branch, commit: tip, expected, base = null }, started) {
  const from = expected ?? base;
  if (!isBranch(branch) || !isSha(tip) || !isSha(from)) return never(no('not-allowed', 'bad-change'));
  const helper = signInWith(await gh.where());
  if (!helper) return never({ reason: 'program-missing' });
  // Those of the system stay for the push, because the certificates of Windows are there. One that changes the address stops it.
  const system = { GIT_CONFIG_NOSYSTEM: '0' };
  const answer = await git.inOwn(project, async ({ own }) => {
    const names = await own(['config', '--list', '--name-only', '-z'], { env: system });
    if (names.code !== 0 || names.stdout.split('\0').some((name) => REWRITES.test(name))) return never({ reason: 'not-allowed', detail: 'address-rewritten' });
    // A lease alone would also let a branch go back, or take with it commits that nobody was shown.
    const wrong = await whyNotNext(own, from, tip);
    if (wrong) return never(wrong);
    const settings = [...HOOKS_OFF, ...helper, '-c', 'protocol.allow=never', '-c', `protocol.${protocol}.allow=always`];
    const options = ['--porcelain', '--no-verify', '--no-signed', '--no-follow-tags', '--recurse-submodules=no', `--force-with-lease=refs/heads/${branch}:${expected ?? ''}`];
    return pushed(await own([...settings, 'push', ...options, addressOf(place, login), `${tip}:refs/heads/${branch}`], { timeoutMs: PUSH_MS, started, env: system }));
  });
  return answer.arrived ? answer : never(answer);
}

/**
 * `commit` changes the project of a person, so it is made with `project.changing`: under the example it is refused, whoever asks.
 * `addressOf` and `protocol` are for the tests, whose platform is a folder.
 */
export function createGitObjects(given, { startProgram, addressOf = (place, login) => `https://${login}@github.com/${place}.git`, protocol = 'https' } = {}) {
  const git = createOwnGit(given, startProgram);
  const sending = { git, gh: ownWriter('gh', given, startProgram), addressOf, protocol };
  return Object.freeze({ commit: (one) => given.project.changing(() => commit(git, one))(), between: (one) => between(git, one), push: (one, started) => push(sending, one, started) });
}
