/**
 * The one way Emberdoor's code lets git reach a remote: to list, to fetch and to push.
 *
 *   askRemote(cwd, { command, options, remote, refs }, { accepts, ofItsHost, env, ... })
 *     -> { ok, status, out }                    what askGit gives (lib/safe-git.mjs)
 *     or { ok: false, refused: { code, names } }   git was not started for the remote:
 *          'settings'   the repository's own files hold settings that are not in HARMLESS: `names`
 *          'address'    `accepts` says no to an address that git would use
 *          'unread'     git could not say what the settings or the addresses are
 *
 * A setting in a repository can start a program or send git to another address, and git learns new ones. So
 * there is no list of bad names here. The names that count are read first, and every one that comes from the
 * files of the repository (`.git/config`, the one of a worktree, and what they include) has to be in a closed
 * list. The settings of the person's own account and of the system stay: they are that person's choice. The git of
 * Apple has one file more, built into its installation, and gives its settings with the scope `unknown`: that one file
 * counts as the system's (`builtInFile`). Anything else in a scope that git does not know counts as the repository's.
 *
 *  - Names are read, never values: a value can be a credential. So can a part of a name, which is an
 *    address in `url.<address>.insteadOf`: `names` never shows that part.
 *  - A file that the settings include is read by git with them, so each name in it is asked about like any other.
 *  - `ofItsHost(address)` says whether an https address is on the host of the expected repository. A header is
 *    allowed only for such an address, and only its name is looked at. Without the function none is allowed.
 *  - The addresses of the remote are the one value that has to be read, after what git makes of them
 *    (`insteadOf`). They go to `accepts`, in this process, and nowhere else.
 *  - What can be switched off on the command line is switched off always, also when the person's account sets it.
 *  - git gets the variables of ENVIRONMENT and no other: none that begins with `GIT_`.
 *  - The rules are asked again for each command. Between the question and the command somebody who may write to
 *    `.git` can still change it: that person can start programs without this.
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { projectFolders } from '../scripts/win-spawn.mjs';
import { askGit } from './safe-git.mjs';

/**
 * What `git init`, `git clone` and `actions/checkout` with its default token write, then what people and their tools add to a
 * clone, and why each does no harm. The second part was tried on a list, a fetch and a push, with a program in place of each value. In
 * this list `*` is the part between the first and the last point. A new name needs its reason here.
 */
export const HARMLESS = Object.freeze({
  'core.repositoryformatversion': 'the format of the folder: git refuses one that it does not know',
  'core.bare': 'whether there are working files',
  'core.filemode': 'how the files of this disk are compared',
  'core.ignorecase': 'how the files of this disk are compared',
  'core.precomposeunicode': 'how the files of this disk are named',
  'core.symlinks': 'how links are written on this disk',
  'core.logallrefupdates': 'whether git notes where a branch was',
  'extensions.objectformat': 'the kind of hash of the objects',
  'extensions.refstorage': 'how the branches are stored',
  'remote.*.url': 'the address, which is compared with the one that is expected',
  'remote.*.fetch': 'which branches a plain fetch brings: every call here names its own',
  'remote.*.tagopt': 'whether a plain fetch brings tags: every call here says no',
  'branch.*.remote': 'for a push or a pull that names no remote: every call here names one',
  'branch.*.merge': 'for a pull, which is never made here',
  'branch.*.rebase': 'for a pull, which is never made here',
  'include.path': 'brings other settings, and each of them is asked about as if it stood here',
  'includeif.*.path': 'the same, and only while its condition holds: git reads it, or not, in the same way for the question and for the call',
  'user.name': 'a text for new commits: nothing is started and nothing is asked',
  'user.email': 'a text for new commits: nothing is started and nothing is asked',
  'gc.auto': 'when git tidies up by itself, which is switched off in every call here',
  'submodule.*.url': 'the address of a submodule: no call here goes into one',
  'submodule.*.active': 'whether a submodule is used: no call here goes into one',
  'lfs.repositoryformatversion': 'a number that only Git LFS reads: no call here starts it, because it starts from a filter or a hook',
  'lfs.*.access': 'how Git LFS signs in to an address, which it does not choose; git does not read it',
  'lfs.*.locksverify': 'whether the hook of Git LFS asks for locks before a push: the hooks are switched off, and git does not read it',
  'remote.*.gh-resolved': 'which repository `gh` takes for its own commands: git does not read it',
  'branch.*.vscode-merge-base': 'a note of VS Code about where a branch began: git does not read it',
  'branch.*.pushremote': 'for a push that names no remote: every call here names one, and its addresses are compared',
  'core.autocrlf': 'the line ends of the working files, which no call here reads or writes',
  'pull.rebase': 'for a pull, which is never made here',
  'push.autosetupremote': 'for a push that names no branch: every call here names its own',
  'commit.gpgsign': 'for the commits of `git commit`: no call here makes one, and the signature of a push is switched off',
  'user.signingkey': 'the name of a key, which is not a program: nothing is signed here',
  'core.sparsecheckout': 'which files are in the working folder: no call here writes one',
});
/** Allowed when the address between the points is on the host of the expected repository: that host gets what it is sent anyway. */
const HEADER = 'http.*.extraheader';

/** Given on the command line of every call, so they win over every file. */
const OFF = Object.freeze([
  'push.gpgSign=false',
  // For the objects of another repository: git would ask this program for its branches. The text ends at once and names none.
  'core.alternateRefsCommand=exit 0 #',
  'fetch.bundleURI=',
  'transfer.bundleURI=false',
  'gc.auto=0',
  'maintenance.auto=false',
  'submodule.recurse=false',
  'fetch.recurseSubmodules=false',
  'push.recurseSubmodules=no',
]);
/** The commands that may be asked for. The option wins also over what `.gitmodules` says of one submodule. */
const COMMANDS = Object.freeze({
  'ls-remote': (git, more) => git(['ls-remote', ...more]),
  fetch: (git, more) => git(['fetch', '--no-recurse-submodules', ...more]),
  push: (git, more) => git(['push', '--recurse-submodules=no', ...more]),
});

/** What git and the person's own ssh or credential helper need: where they are, who the person is, and the way out. */
const ENVIRONMENT = new Set([
  'PATH', 'HOME', 'USER', 'LOGNAME', 'XDG_CONFIG_HOME', 'XDG_RUNTIME_DIR', 'TMPDIR',
  'USERPROFILE', 'USERNAME', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'PATHEXT', 'TEMP', 'TMP',
  'SSH_AUTH_SOCK', 'DBUS_SESSION_BUS_ADDRESS', // the ssh agent, and the key ring of a Linux desktop
  'GH_TOKEN', 'GITHUB_TOKEN', 'GH_CONFIG_DIR', // for a person whose account names `gh` as the helper
  'HTTPS_PROXY', 'NO_PROXY', 'ALL_PROXY', 'SSL_CERT_FILE', 'SSL_CERT_DIR',
]);
const needed = (env) => Object.fromEntries(Object.entries(env).filter(([k]) => ENVIRONMENT.has(k.toUpperCase())));

const WAYS = { GIT_ALLOW_PROTOCOL: 'https:ssh' };
/** Settings of the account, of the system, and of the command line, which only this file writes. */
const NOT_OF_THE_REPOSITORY = new Set(['system', 'global', 'command']);

/** `http.https://user:secret@host/.extraheader` -> `http.*.extraheader`. git gives the two ends in small letters. */
const kindOf = (name) => {
  const [first, last] = [name.indexOf('.'), name.lastIndexOf('.')];
  return first === last ? name : `${name.slice(0, first)}.*${name.slice(last)}`;
};

const isHarmless = (name, ofItsHost) => (kindOf(name) === HEADER ? ofItsHost(name.slice('http.'.length, name.lastIndexOf('.'))) : Object.hasOwn(HARMLESS, kindOf(name)));

const isInside = (dir, file) => {
  const way = path.relative(dir, file);
  return way.split(path.sep)[0] !== '..' && !path.isAbsolute(way);
};

/**
 * The settings file that is built into the git that runs, `<installation>/share/git-core/gitconfig`; null when that
 * file cannot be trusted, and undefined when git does not say which repository this is. The place
 * comes from git itself and from nothing that a repository can write: `GIT_EXEC_PATH` is not handed on, and git is
 * never one that is in the project. It has to be a file, not a link, and no part of it may lead out of the
 * installation or stand in the repository, in its `.git` or, for a worktree, in the repository that it belongs to.
 */
function builtInFile(git, cwd) {
  const said = (r) => (r.ok ? r.out.toString('utf8').replace(/\r?\n$/, '') : '');
  const [programs, common] = [said(git(['--exec-path'])), said(git(['rev-parse', '--path-format=absolute', '--git-common-dir']))];
  if (!path.isAbsolute(common)) return undefined;
  if (!path.isAbsolute(programs)) return null;
  const inInstallation = (dir) => path.resolve(dir, '..', '..', 'share', 'git-core', 'gitconfig');
  const file = inInstallation(programs);
  try {
    const real = fs.realpathSync.native(file);
    if (!fs.lstatSync(file).isFile() || real !== inInstallation(fs.realpathSync.native(programs))) return null;
    return projectFolders([cwd, common]).some((dir) => isInside(dir, file) || isInside(dir, real)) ? null : file;
  } catch { return null; } // not there, or nobody may look
}

/** The kinds of setting that the repository's own files hold and that are not in the list; null when git cannot say. */
function unknownIn(git, ofItsHost, cwd) {
  const r = git(['config', '--list', '--name-only', '--show-scope', '--show-origin', '--includes', '-z']);
  const parts = r.out.toString('utf8').split('\0');
  if (!r.ok || parts.pop() !== '' || parts.length % 3) return null;
  const all = Array.from({ length: parts.length / 3 }, (_, i) => ({ scope: parts[i * 3], origin: parts[i * 3 + 1], name: parts[i * 3 + 2] }));
  const builtIn = all.some(({ scope }) => scope === 'unknown') ? builtInFile(git, cwd) : null;
  if (builtIn === undefined) return null;
  const isBuiltIn = ({ scope, origin }) => scope === 'unknown' && builtIn !== null && origin === `file:${builtIn}`;
  const names = all.filter((s) => !NOT_OF_THE_REPOSITORY.has(s.scope) && !isBuiltIn(s)).map((s) => s.name);
  return [...new Set(names.filter((n) => !isHarmless(n, ofItsHost)).map(kindOf))].sort();
}

/** Every address that git would fetch from or push to, one in a line; null when git cannot say. An empty line is a part of an address too. */
function addressesOf(git, remote) {
  const found = [git(['remote', 'get-url', '--all', '--', remote]), git(['remote', 'get-url', '--all', '--push', '--', remote])];
  const lists = found.map((r) => (r.ok ? r.out.toString('utf8').split('\n').slice(0, -1) : []));
  return lists.every((l) => l.length) ? lists.flat() : null;
}

export function askRemote(cwd, { command, options = [], remote, refs = [] }, { accepts, ofItsHost = () => false, env = process.env, ...more }) {
  if (!Object.hasOwn(COMMANDS, command)) throw new Error('not a command for a remote');
  const same = { ...more, env: needed(env), settings: OFF };
  const no = (code, names = []) => ({ ok: false, status: null, out: Buffer.alloc(0), refused: { code, names } });
  const local = (args) => askGit(cwd, args, { ...same, input: '' });
  const open = (args) => askGit(cwd, args, { ...same, extra: WAYS });
  const unknown = unknownIn(local, ofItsHost, cwd);
  if (!unknown) return no('unread');
  if (unknown.length) return no('settings', unknown);
  const addresses = addressesOf(local, remote);
  if (!addresses) return no('unread');
  if (!addresses.every((a) => accepts(a))) return no('address');
  return COMMANDS[command](open, [...options, remote, ...refs]);
}
