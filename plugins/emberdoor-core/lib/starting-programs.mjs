/**
 * The programs that only start another one (`sudo -u a rm x`, `timeout 5 rm x`), in one table for every rule that looks behind them.
 *
 *   WRAPPERS               the table. lib/test-authorization/command-runs.mjs reads all of it
 *   startsAnother(word)    is it one of those marked `here`?
 *   programAt(words, of)   the command in `words` behind assignments, words of the shell and the programs marked `here`
 *
 * An option that the table does not know may take a value or not. Both readings are given: the first takes none, the others
 * are for a rule that asks, never for one that refuses. Node standard library only.
 */
import { step } from './judge-budget.mjs';

/**
 * `takes`: options with a value, `takes2` with two. `at`: the words that must come first, or it starts nothing. `may`: words that
 * may come first. `skip`: words before the command. `split`: the option whose value is the command. `asks`: a first word that only
 * asks. `packages`: the command is a package. `after`: the command stands only behind this word. `late`: it may begin later.
 * `place`: a word alone is the name of a place, and the command may stand behind "--". `idle`: with no command it opens nothing. `whole`: every
 * option with a value is in `takes`. `here`: it runs the command on this machine and on the same files, and takes nothing else from it.
 * `folder`: the option whose value is the folder the command runs in. `home`: "~" is a folder to start in.
 * Every other one than `idle` opens a shell when it is given no command, and that shell runs its input: command-runs.mjs, opened().
 */
const WRAP = {
  sudo: { here: true, folder: '-D --chdir', takes: '-u -g -h -p -C -T -D -R -r -t -U --user --group --host --chdir' }, doas: { here: true, takes: '-u -C' }, env: { here: true, folder: '-C --chdir', idle: true, takes: '-u -C --unset --chdir', split: '-S' },
  nice: { here: true, takes: '-n' }, ionice: { here: true, takes: '-c -n -p' }, timeout: { here: true, takes: '-s -k --signal --kill-after', skip: 1 }, gtimeout: { here: true, takes: '-s -k', skip: 1 },
  stdbuf: { here: true, takes: '-i -o -e' }, watch: { takes: '-n', late: true }, strace: { here: true, takes: '-e -o -p -s -u -E' }, ltrace: { here: true, takes: '-e -o -p -s -u' }, dtruss: { here: true, takes: '-n -p' }, flock: { here: true, takes: '-w -E', skip: 1 },
  nohup: { here: true }, setsid: { here: true }, time: { here: true, takes: '-o -f' }, command: { here: true, asks: /^-[a-zA-Z]*[vV]/ }, builtin: { here: true }, exec: { here: true, idle: true, takes: '-a' }, unbuffer: { here: true }, torsocks: { here: true }, torify: { here: true }, tsocks: { here: true }, busybox: { here: true }, caffeinate: { here: true, takes: '-t -w' },
  proxychains: { here: true, takes: '-f' }, proxychains4: { here: true, takes: '-f' }, runuser: { here: true, takes: '-u -g -G' }, chronic: { here: true }, script: { takes: '-c -t -T -m -I -O -B -o -E', skip: 1, whole: true }, unshare: { here: true }, nsenter: { takes: '-t -S -G --target --setuid --setgid' }, chroot: { skip: 1 }, faketime: { here: true, takes: '-f', skip: 1 },
  noglob: { here: true }, nocorrect: { here: true }, arch: { here: true }, pkexec: { here: true, takes: '--user' }, taskset: { here: true, skip: 1 }, firejail: { here: true }, proot: { takes: '-r -b -w -q' }, setpriv: { here: true, takes: '--reuid --regid --groups --inh-caps --bounding-set' },
  bwrap: { takes: '--unsetenv --dev --proc --tmpfs --dir --chdir --uid --gid --hostname --remount-ro --cap-add --cap-drop', takes2: '--bind --ro-bind --dev-bind --bind-try --ro-bind-try --symlink --setenv --file' },
  'systemd-run': { here: true, takes: '-u -p -E -M -H --unit --property --setenv --uid --gid --slice --machine --host --description', lateWhen: /^--(?:on-|timer-property)/ }, launchctl: { at: 'submit', takes: '-l -p -o -e' },
  lima: {}, wsl: { home: true, takes: '-d -u --distribution --user --cd --shell-type' }, npx: { takes: '-p --package -c --call', packages: true }, bunx: { packages: true }, uvx: { takes: '--from --with -p' }, pipx: { at: 'run' }, 'start-process': { takes: '-WorkingDirectory -Verb -WindowStyle' }, saps: {}, start: {},
  npm: { at: 'exec|x', packages: true, takes: '-p --package -c --call' }, pnpm: { may: 'exec|dlx|x|run', packages: true, takes: '-C --dir --filter' }, yarn: { may: 'exec|dlx|run', packages: true, takes: '--cwd' }, bun: { at: 'x', packages: true },
  uv: { at: 'run', takes: '--python -p --with --extra --group --project --directory --env-file' }, poetry: { at: 'run|shell' }, pipenv: { at: 'run|shell' }, pdm: { at: 'run' }, hatch: { at: 'run' }, rye: { at: 'run' }, conda: { at: 'run', takes: '-n -p --name --prefix --cwd' }, mamba: { at: 'run', takes: '-n -p' },
  bundle: { at: 'exec' }, composer: { at: 'exec' }, snap: { at: 'run' }, flatpak: { at: 'run' }, mise: { at: 'exec|x' }, asdf: { at: 'exec' }, direnv: { at: 'exec', skip: 1 }, rbenv: { at: 'exec' }, pyenv: { at: 'exec' }, op: { at: 'run' }, doppler: { at: 'run' }, 'aws-vault': { at: 'exec', skip: 1 },
  lxc: { at: 'exec|shell', skip: 1 }, incus: { at: 'exec|shell', skip: 1 }, 'lxc-attach': { takes: '-n --name' }, distrobox: { at: 'enter', takes: '-n --name', skip: 1, place: true }, toolbox: { at: 'run|enter', takes: '-c --container', place: true }, ctr: { at: 'run', skip: 2 }, limactl: { at: 'shell', skip: 1 }, multipass: { at: 'exec|shell', skip: 1 }, orb: { takes: '-m -u' },
  sshpass: { takes: '-p -f -d -P' }, mosh: { skip: 1, takes: '-p' }, minikube: { at: 'ssh', takes: '-p -n --profile --node', place: true }, colima: { at: 'ssh', takes: '-p --profile', place: true }, 'podman-machine': { at: 'machine ssh', takes: '--username', place: true },
  gcloud: { at: 'compute ssh', takes: '--zone --project --command --ssh-flag --ssh-key-file --account --configuration', skip: 1 }, fakeroot: { here: true, takes: '-l -s -i -b' }, apptainer: { at: 'exec|run|shell', takes: '-B --bind -H --home -W --workdir --pwd --env --overlay', skip: 1 }, singularity: { at: 'exec|run|shell', takes: '-B --bind -H --home -W --workdir --pwd --env --overlay', skip: 1 }, machinectl: { at: 'shell', skip: 1 }, 'systemd-nspawn': { takes: '-D -M -u -i --directory --machine --user --image --bind' }, crictl: { at: 'exec', skip: 1 },
  tini: { here: true }, 'dumb-init': { here: true }, gosu: { here: true, skip: 1 }, 'su-exec': { here: true, skip: 1 }, valgrind: { here: true }, perf: { at: 'stat|record|trace', takes: '-e -o -F -p' }, rlwrap: { here: true }, 'ssh-agent': { here: true }, 'dbus-run-session': { here: true }, 'xvfb-run': { here: true, takes: '-n -s -e -f -w' }, prlimit: { here: true }, numactl: { here: true, takes: '-m -N -C' }, chrt: { here: true, skip: 1 }, cpulimit: { here: true, takes: '-l -p -e' }, trickle: { takes: '-d -u -w -s -t' }, dotenv: { takes: '-f -e' }, 'dotenvx': { at: 'run', takes: '-f' }, chamber: { at: 'exec', skip: 1 }, vagrant: { at: 'ssh', takes: '-c --command', place: true },
  ip: { at: 'netns exec', skip: 1 }, gdb: { after: '--args' }, lldb: { after: '--' }, open: { after: '-a' }, entr: {}, watchexec: { takes: '-w -e -i -f -s -d', late: true }, foreman: { at: 'run' }, heroku: { at: 'run', takes: '-a --app -r -s' }, gh: { at: 'codespace ssh', takes: '-c --codespace', place: true },
};
export const WRAPPERS = new Map(Object.entries(WRAP).map(([name, w]) => [name, { ...w, takes: new Set((w.takes ?? '').split(' ')), takes2: new Set((w.takes2 ?? '').split(' ')), folder: new Set((w.folder ?? '').split(' ')), at: w.at?.split(' ').map((x) => new RegExp(`^(?:${x})$`)) ?? [], may: w.may ? new RegExp(`^(?:${w.may})$`) : null, skip: w.skip ?? 0 }]));

/** Does the program that `word` calls only start another one, on the same files? */
export const startsAnother = (word) => Boolean(WRAPPERS.get(String(word).split(/[\\/]/).at(-1).toLowerCase().replace(/\.exe$/, ''))?.here);

const ASSIGNS = /^[A-Za-z_]\w*=/;
/**
 * Typed as they stand here, these run what follows in the shell itself, so that a `cd` behind them moves it. Behind every
 * other starting program, and behind these given by a path, the `cd` is that of a child. `exec` is not among them: it ends the shell.
 * The value: the shell in which it is a child's all the same. Measured with zsh 5.9 and bash 5.3: `command cd a` and `time -p cd a`
 * move bash and not zsh, `noglob cd a` and `nocorrect cd a` move zsh and not bash. Nothing says which one runs a command.
 */
const IN_SHELL = new Map([['command', 'zsh'], ['builtin', null], ['time', null], ['noglob', 'bash'], ['nocorrect', 'bash']]);
/** Two of them may each stop one shell, as in `command noglob cd a`: then it moves none. */
const stopped = (place, shell) => (!shell || place.stays === shell ? {} : place.stays ? { child: true } : { stays: shell });
/** Words of the shell before a command. */
const KEYWORDS = new Set(['coproc', '{', '}', '!', 'then', 'do', 'else', 'elif', 'if', 'while', 'until']);
/** `env -S 'rm a'`, `-S'rm a'`, `--split-string='rm a'`: the command is the text of the option. */
const SPLIT = /^(?:-[a-zA-Z0]*S|--split-string=?)(.*)$/s;

/** The words to go on from behind the word at `at`, one of the options of `w`: the likeliest last. */
function behindOption(place, w) {
  const { words, at } = place;
  const word = words[at];
  // `time` with an option is another program in zsh. `builtin --` runs nothing in zsh, and `builtin` with another option nothing in either.
  const as = { ...place, w, ...(w === WRAPPERS.get('time') ? stopped(place, 'zsh') : w === WRAPPERS.get('builtin') ? (word === '--' ? stopped(place, 'zsh') : { child: true }) : {}) };
  const on = (to, more = {}) => ({ ...as, at: to, ...more });
  if (word === '--') return [on(at + 1 + w.skip, { w: null })];
  const text = w.split ? SPLIT.exec(word)?.[1] : undefined;
  if (text !== undefined) {
    const [given, rest] = text ? [text, at + 1] : [words[at + 1] ?? '', at + 2];
    step(words.length + given.length);
    return [{ ...as, words: [...given.trim().split(/\s+/), ...words.slice(rest)], at: 0 }];
  }
  if (w.takes2.has(word)) return [on(at + 3)];
  if (w.folder.has(word)) return [on(at + 2, { folder: words[at + 1] })];
  if (w.takes.has(word)) return [on(at + 2)];
  const [name, glued] = word.startsWith('--') ? [word.split('=')[0], word.slice(word.indexOf('=') + 1)] : [word.slice(0, 2), word.slice(2)];
  if (word.startsWith('--') ? word.includes('=') : glued && w.takes.has(name)) return [on(at + 1, w.folder.has(name) ? { folder: glued } : {})];
  if (words[at + 2] === undefined || words[at + 1].startsWith('-')) return [on(at + 1)];
  // `sudo -Eu a rm x`: the last letter of a group is the option with the value.
  return /^-[a-zA-Z]{2,}$/.test(word) && w.takes.has(`-${word.at(-1)}`) ? [on(at + 1), on(at + 2)] : [on(at + 2), on(at + 1)];
}

/** One word further on. `found`: here stands the program itself. */
function further(place, of) {
  const { words, at, w } = place;
  const word = words[at];
  if (ASSIGNS.test(word)) return [{ ...place, at: at + 1 }];
  if (w) return w.asks?.test(word) ? null : word.startsWith('-') && (word !== '-' || w.split) ? behindOption(place, w) : [{ ...place, at: at + w.skip, w: null }];
  // `coproc NAME { … }`: the word after it is a name when a block follows.
  if (KEYWORDS.has(word.toLowerCase())) return [{ ...place, at: at + (word === 'coproc' && words[at + 2] === '{' ? 2 : 1), child: place.child || word === 'coproc' }];
  const row = WRAPPERS.get(of(word));
  return row?.here ? [{ ...place, at: at + 1, w: row, behind: true, ...(IN_SHELL.has(word) ? stopped(place, IN_SHELL.get(word)) : { child: true }) }] : null;
}

/**
 * What a reader that follows `cd` finds, once for each shell where the two part: `look(stays)`, and `stays(seg)` says whether
 * a `cd` of this command, as parse() gives it, leaves the shell where it is.
 */
export function inEachShell(look) {
  let parted = false;
  const as = (shell) => look((seg) => { parted ||= Boolean(seg.stays); return seg.stays === shell; });
  const found = [as('bash')];
  return parted ? [...found, as('zsh')] : found;
}

/**
 * `of(word)`: the name of the program a word calls.
 * @returns {{ words: string[], child: boolean, stays?: string, behind?: true, folder?: string, others: { words: string[], child: boolean, stays?: string, behind?: true, folder?: string }[] }}
 *   `words`: the program and its arguments, none when it starts nothing. `folder`: the one it is started in, when an option
 *   says so. `child`: a child of the shell runs it. `stays`: the one shell, `bash` or `zsh`, for which a child does.
 *   `behind`: another word starts it, be it a child's or not.
 */
export function programAt(words, of) {
  const found = [];
  const seen = new Map(); // for each list of words, the places that were looked at
  const todo = [{ words, at: 0, w: null, folder: undefined }];
  while (todo.length) {
    step(1);
    const place = todo.pop();
    const { words: list, at, w, folder, child = false, stays, behind } = place;
    if (at >= list.length) continue;
    if (!seen.has(list)) seen.set(list, new Set());
    const key = `${at} ${w ? 'o' : 'c'}`;
    if (seen.get(list).has(key)) continue;
    seen.get(list).add(key);
    const next = further(place, of);
    if (next) { todo.push(...next); continue; }
    step(list.length - at);
    found.push({ words: list.slice(at), child, ...(stays ? { stays } : {}), ...(behind ? { behind } : {}), ...(folder === undefined ? {} : { folder }) });
  }
  const [first = { words: [] }, ...others] = found;
  return { ...first, others };
}
