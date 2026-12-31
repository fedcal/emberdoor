/**
 * What starts another program: a closed list. Data and small readers for command-runs.mjs; nothing here runs.
 *
 *   WRAPPERS    programs whose arguments hold a whole command: which words come first, and which options take a value
 *   TEXTS       options (and words) of other programs whose value is a text that a shell runs
 *   RUNS_ITS_VALUE   variables of the environment that hold a command
 *   inContainer      the commands a container tool runs in a place of its own
 *
 * A program that stands in none of them is taken to start none of its words. That is a choice: an argument, a path or a text is
 * no reason to refuse. So a wrapper that is missing here hides what it starts, which the header of the gate says. Add it with a
 * test in authorization-review-2.test.mjs.
 */
import { plainName } from './programs.mjs';

/**
 * `takes`: options with a value, `takes2` with two. `at`: the words that must come first, or it starts nothing. `may`: words that
 * may come first. `skip`: words before the command. `split`: the option whose value is the command. `asks`: a first word that only
 * asks. `packages`: the command is a package. `after`: the command stands only behind this word. `late`: it may begin later.
 * `place`: a word alone is the name of a place, and the command may stand behind "--". `idle`: with no command it opens nothing. `whole`: every
 * option with a value is in `takes`. `home`: "~" is a folder to start in.
 * Every other one than `idle` opens a shell when it is given no command, and that shell runs its input: command-runs.mjs, opened().
 */
const WRAP = {
  sudo: { takes: '-u -g -h -p -C -T -D -R -r -t -U --user --group --host --chdir' }, doas: { takes: '-u -C' }, env: { idle: true, takes: '-u -C --unset --chdir', split: '-S' },
  nice: { takes: '-n' }, ionice: { takes: '-c -n -p' }, timeout: { takes: '-s -k --signal --kill-after', skip: 1 }, gtimeout: { takes: '-s -k', skip: 1 },
  stdbuf: { takes: '-i -o -e' }, watch: { takes: '-n -d', late: true }, strace: { takes: '-e -o -p -s -u -E' }, ltrace: { takes: '-e -o -p -s -u' }, dtruss: { takes: '-n -p' }, flock: { takes: '-w -E', skip: 1 },
  nohup: {}, setsid: {}, time: { takes: '-o -f' }, command: { asks: /^-[a-zA-Z]*[vV]/ }, builtin: {}, exec: { idle: true, takes: '-a' }, unbuffer: {}, torsocks: {}, torify: {}, tsocks: {}, busybox: {}, caffeinate: { takes: '-t -w' },
  proxychains: { takes: '-f' }, proxychains4: { takes: '-f' }, runuser: { takes: '-u -g -G' }, chronic: {}, script: { takes: '-c -t -T -m -I -O -B -o -E', skip: 1, whole: true }, unshare: {}, nsenter: { takes: '-t -S -G --target --setuid --setgid' }, chroot: { skip: 1 }, faketime: { takes: '-f', skip: 1 },
  noglob: {}, nocorrect: {}, arch: {}, pkexec: { takes: '--user' }, taskset: { skip: 1 }, firejail: {}, proot: { takes: '-r -b -w -q' }, setpriv: { takes: '--reuid --regid --groups --inh-caps --bounding-set' },
  bwrap: { takes: '--unsetenv --dev --proc --tmpfs --dir --chdir --uid --gid --hostname --remount-ro --cap-add --cap-drop', takes2: '--bind --ro-bind --dev-bind --bind-try --ro-bind-try --symlink --setenv --file' },
  'systemd-run': { takes: '-u -p -E -M -H --unit --property --setenv --uid --gid --slice --machine --host --description', lateWhen: /^--(?:on-|timer-property)/ }, launchctl: { at: 'submit', takes: '-l -p -o -e' },
  lima: {}, wsl: { home: true, takes: '-d -u --distribution --user --cd --shell-type' }, npx: { takes: '-p --package -c --call', packages: true }, bunx: { packages: true }, uvx: { takes: '--from --with -p' }, pipx: { at: 'run' }, 'start-process': { takes: '-WorkingDirectory -Verb -WindowStyle' }, saps: {}, start: {},
  npm: { at: 'exec|x', packages: true, takes: '-p --package -c --call' }, pnpm: { may: 'exec|dlx|x|run', packages: true, takes: '-C --dir --filter' }, yarn: { may: 'exec|dlx|run', packages: true, takes: '--cwd' }, bun: { at: 'x', packages: true },
  uv: { at: 'run', takes: '--python -p --with --extra --group --project --directory --env-file' }, poetry: { at: 'run|shell' }, pipenv: { at: 'run|shell' }, pdm: { at: 'run' }, hatch: { at: 'run' }, rye: { at: 'run' }, conda: { at: 'run', takes: '-n -p --name --prefix --cwd' }, mamba: { at: 'run', takes: '-n -p' },
  bundle: { at: 'exec' }, composer: { at: 'exec' }, snap: { at: 'run' }, flatpak: { at: 'run' }, mise: { at: 'exec|x' }, asdf: { at: 'exec' }, direnv: { at: 'exec', skip: 1 }, rbenv: { at: 'exec' }, pyenv: { at: 'exec' }, op: { at: 'run' }, doppler: { at: 'run' }, 'aws-vault': { at: 'exec', skip: 1 },
  lxc: { at: 'exec|shell', skip: 1 }, incus: { at: 'exec|shell', skip: 1 }, 'lxc-attach': { takes: '-n --name' }, distrobox: { at: 'enter', takes: '-n --name', skip: 1, place: true }, toolbox: { at: 'run|enter', takes: '-c --container', place: true }, ctr: { at: 'run', skip: 2 }, limactl: { at: 'shell', skip: 1 }, multipass: { at: 'exec|shell', skip: 1 }, orb: { takes: '-m -u' },
  sshpass: { takes: '-p -f -d -P' }, mosh: { skip: 1, takes: '-p' }, minikube: { at: 'ssh', takes: '-p -n --profile --node', place: true }, colima: { at: 'ssh', takes: '-p --profile', place: true }, 'podman-machine': { at: 'machine ssh', takes: '--username', place: true },
  gcloud: { at: 'compute ssh', takes: '--zone --project --command --ssh-flag --ssh-key-file --account --configuration', skip: 1 }, fakeroot: { takes: '-l -s -i -b' }, apptainer: { at: 'exec|run|shell', takes: '-B --bind -H --home -W --workdir --pwd --env --overlay', skip: 1 }, singularity: { at: 'exec|run|shell', takes: '-B --bind -H --home -W --workdir --pwd --env --overlay', skip: 1 }, machinectl: { at: 'shell', skip: 1 }, 'systemd-nspawn': { takes: '-D -M -u -i --directory --machine --user --image --bind' }, crictl: { at: 'exec', skip: 1 },
  tini: {}, 'dumb-init': {}, gosu: { skip: 1 }, 'su-exec': { skip: 1 }, valgrind: {}, perf: { at: 'stat|record|trace', takes: '-e -o -F -p' }, rlwrap: {}, 'ssh-agent': {}, 'dbus-run-session': {}, 'xvfb-run': { takes: '-n -s -e -f -w' }, prlimit: {}, numactl: { takes: '-m -N -C' }, chrt: { skip: 1 }, cpulimit: { takes: '-l -p -e' }, trickle: { takes: '-d -u -w -s -t' }, dotenv: { takes: '-f -e' }, 'dotenvx': { at: 'run', takes: '-f' }, chamber: { at: 'exec', skip: 1 }, vagrant: { at: 'ssh', takes: '-c --command', place: true },
  ip: { at: 'netns exec', skip: 1 }, gdb: { after: '--args' }, lldb: { after: '--' }, open: { after: '-a' }, entr: {}, watchexec: { takes: '-w -e -i -f -s -d', late: true }, foreman: { at: 'run' }, heroku: { at: 'run', takes: '-a --app -r -s' }, gh: { at: 'codespace ssh', takes: '-c --codespace', place: true },
};
export const WRAPPERS = new Map(Object.entries(WRAP).map(([name, w]) => [name, { ...w, takes: new Set((w.takes ?? '').split(' ')), takes2: new Set((w.takes2 ?? '').split(' ')), at: w.at?.split(' ').map((x) => new RegExp(`^(?:${x})$`)) ?? [], may: w.may ? new RegExp(`^(?:${w.may})$`) : null, skip: w.skip ?? 0 }]));

/** Every shell the gate knows: the one list for `sh -c`, for a pipe into a shell, for a script and for a pane. */
export const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'ksh93', 'ash', 'fish', 'tcsh', 'csh', 'mksh', 'yash', 'rbash', 'nu', 'elvish']);
/** They open the shell of a user or a group. Their first word is that name, never a script. */
export const AS_USER = new Set(['su', 'runuser', 'sg', 'newgrp']);
/** Options of a shell, of su and of sg whose value is no command. */
export const SHELL_TAKES = new Set(['-o', '+o', '-O', '+O', '--rcfile', '--init-file', '-g', '-G', '-w', '--shell', '--group', '--supp-group', '--whitelist-environment']);

/** The same program under another first word: [name, arguments]. */
export function sameAs(name, args) {
  if (['k3s', 'microk8s', 'minikube'].includes(name) && args[0] === 'kubectl') return ['kubectl', args.slice(args[1] === '--' ? 2 : 1)];
  if (['slogin', 'rsh', 'dbclient'].includes(name)) return ['ssh', args];
  if (name === 'tsh' && args[0] === 'ssh') return ['ssh', args.slice(1)];
  if (name === 'podman' && args[0] === 'machine') return ['podman-machine', args];
  return [name, args];
}
export const LANGUAGES = /^(python[\d.]*|py|pypy[\d.]*|ipython[\d.]*|ruby|perl|node|nodejs|php|deno|bun|[gmn]?awk|osascript|expect|tclsh|lua[\d.]*|rscript)$/;
/** Options of an interpreter that take the next word, or what is glued to them, and hold no code. */
const VALUED = [[/^(?:py|python|pypy|ipython)/, '-W -X'], [/^perl/, '-I'], [/^ruby/, '-I -r -C'], [/^node/, '-r --require --import --loader --experimental-loader --env-file -C --conditions'], [/^php/, '-c -d -t -z'], [/^bun/, '-r --preload'], [/^deno/, '--config --import-map']].map(([name, list]) => [name, new Set(list.split(' '))]);
export const valuedOf = (name) => VALUED.find(([like]) => like.test(name))?.[1] ?? new Set();
/** With this option alone the file is only looked at. `node --test` runs it. */
export const onlyChecks = (name, option) => (/^node/.test(name) ? option === '--check' : name === 'php' && option === '-l');
/** Modules and programs of Python that run the script behind their own options. */
export const RUNNERS = { pdb: { takes: new Set(['-c', '--command']) }, coverage: { at: 'run', takes: new Set('--source --source-pkgs --omit --include --rcfile --concurrency --context --data-file --debug'.split(' ')) } };
/** The ways a line of code starts a program. A backtick does it in three languages. */
export const STARTS_ANOTHER = /\bsystem\b|popen|subprocess|\bexec\w*\s*[("'\s]|child_process|spawn|passthru|proc_open|shell_exec|do shell script|\|\s*"(?:\S{0,100}\/)?\w{0,20}sh\b|getline|create_(?:task|subprocess)|\bopen\s*\([^)]{0,300}\||%x\W|\bqx\W|\bpty\b/i;
export const BACKTICK_RUNS = /^(?:ruby|perl|php)/;
export const PANES = new Set(['tmux', 'screen']);

export const RUNS_ITS_VALUE = /^(?:\w*PAGER|\w*EDITOR|VISUAL|BROWSER|\w*_COMMAND|\w*_RSH|LESSOPEN|LESSCLOSE|GIT_SSH|GIT_EXTERNAL_DIFF|\w*_ASKPASS)$/;
/** Settings of git whose value is a command, always or when it begins with "!". */
const GIT_RUNS = /^(?:core\.(?:pager|editor|sshcommand|fsmonitor)|pager\.|sequence\.editor|diff\.(?:external|.*\.(?:command|textconv))|.*\.cmd|filter\.|credential\.)/i;
const gitSetting = (key = '', value = '') => (/^alias\./i.test(key) ? (value.startsWith('!') ? [value.slice(1)] : []) : GIT_RUNS.test(key) ? [value.replace(/^!/, '')] : []);
/** `-c x`, `--command x`, `--command=x`, and `-cx` for an option of one letter. */
const valuesOf = (args, names) => args.flatMap((a, i) => (names.includes(a) ? [args[i + 1] ?? ''] : names.filter((n) => a.startsWith(n.startsWith('--') ? `${n}=` : n) && /^--.|^-\w$/.test(n)).map((n) => a.slice(n.length + (n.startsWith('--') ? 1 : 0)))));
const option = (...names) => (args) => valuesOf(args, names);
const banged = (list) => list.filter((v) => /^:?!/.test(v)).map((v) => v.replace(/^:?!/, ''));
const afterWord = (args, word) => { const at = args.indexOf(word); return at < 0 ? [] : args.slice(at + 1); };

/** From the arguments of a program, the texts among them that a shell runs. */
export const TEXTS = {
  flock: option('-c', '--command'), script: (args) => args.flatMap((a, i) => (/^(?:-[a-z]*c|--command)$/.test(a) ? [args[i + 1] ?? ''] : /^(?:--command=|-[a-z]*?c)(.+)$/s.exec(a)?.slice(1) ?? [])), npx: option('-c', '--call'), npm: option('-c', '--call'), 'nix-shell': option('--run', '--command'), vagrant: option('-c', '--command'), fly: option('-C', '--command'), flyctl: option('-C', '--command'),
  gcloud: option('--command'), ansible: option('-a', '--args'), rsync: option('-e', '--rsh'), scp: option('-S'), sftp: option('-S'), man: option('-P', '--pager'), sort: option('--compress-program'), hyperfine: (args) => args, concurrently: (args) => args, trap: (args) => args.slice(0, 1),
  tar: (args) => [...option('--to-command', '-I', '--use-compress-program')(args), ...args.filter((a) => a.includes('checkpoint-action=exec=')).map((a) => a.split('=exec=')[1])],
  ssh: (args) => valuesOf(args, ['-o']).filter((v) => /^\w*command[= ]/i.test(v)).map((v) => v.replace(/^\w+[= ]\s*/, '')),
  socat: (args) => args.filter((a) => /^(?:exec|system|shell):/i.test(a)).map((a) => a.replace(/^\w+:/, '')), vi: (args) => banged(valuesOf(args, ['-c', '--cmd'])), vim: (args) => banged(valuesOf(args, ['-c', '--cmd'])), nvim: (args) => banged(valuesOf(args, ['-c', '--cmd'])),
  sed: (args) => args.flatMap((a) => a.split(/[;\n{}]/)).flatMap((a) => /^(?:\d+|\$|\/[^/]*\/)?(?:,(?:\d+|\$|\/[^/]*\/))?\s*e\s+(\S.*)$/s.exec(a.trimStart())?.[1] ?? []), alias: (args) => args.filter((a) => a.includes('=')).map((a) => a.slice(a.indexOf('=') + 1)),
  gh: (args) => (args[0] === 'alias' ? banged(args.slice(2)) : []), brew: (args) => (args[0] === 'sh' ? valuesOf(args, ['-c']) : []), 'apt-get': (args) => valuesOf(args, ['-o']).filter((v) => /invoke/i.test(v)).map((v) => v.slice(v.indexOf('=') + 1)),
  git: (args) => [
    ...valuesOf(args, ['-c']).filter((v) => v.includes('=')).flatMap((v) => gitSetting(v.slice(0, v.indexOf('=')), v.slice(v.indexOf('=') + 1))), ...(args.includes('config') ? args.flatMap((a, i) => gitSetting(a, args[i + 1])) : []),
    ...(args.some((a) => ['rebase', 'difftool'].includes(a)) ? valuesOf(args, ['-x', '--exec', '--extcmd']) : []), ...(args.includes('filter-branch') ? args.flatMap((a, i) => (/^--.*-filter$/.test(a) ? [args[i + 1] ?? ''] : [])) : []),
    ...(args.includes('bisect') ? [afterWord(args, 'run').join(' ')] : []), ...(args.includes('submodule') ? [afterWord(args, 'foreach').filter((a) => a !== '--recursive').join(' ')] : []),
  ],
  aws: (args) => (args[0] === 'ssm' ? args.flatMap((a) => (/commands?["']?\s*[=:]/i.test(a) ? [...a.matchAll(/"([^"]+)"|'([^']+)'/g)].map((m) => m[1] ?? m[2]) : [])) : []),
};
TEXTS.gsed = TEXTS.sed;

/** `nix run nixpkgs#nmap -- 192.0.2.5` and `nix shell nixpkgs#nmap -c nmap 192.0.2.5`: rows of words. */
export function inNix(args) {
  const short = (w) => w.split('#').at(-1);
  const rest = args.slice(1).filter((a) => a !== '--');
  if (args[0] === 'run') return [[short(rest.find((a) => !a.startsWith('-')) ?? ''), ...afterWord(args, '--')]];
  const at = args.findIndex((a) => a === '-c' || a === '--command');
  return ['shell', 'develop'].includes(args[0]) ? [at > 0 ? args.slice(at + 1) : []] : [];
}

/** One name for each tool that takes the words of docker, of compose or of kubectl. */
export const CONTAINERS = { docker: 'docker', podman: 'docker', nerdctl: 'docker', 'docker-compose': 'docker-compose', 'podman-compose': 'docker-compose', kubectl: 'kubectl', oc: 'kubectl' };

const values = (list) => new Set(list.split(' '));
const ALONE = values('-d -i -t -it -ti -dit -itd -id -P -q --detach --interactive --tty --rm --init --privileged --read-only --publish-all --quiet --no-deps --use-aliases --service-ports --build --no-TTY -T --no-healthcheck --oom-kill-disable --stdin --quiet-pull --remove-orphans');
const GLOBAL = values('-H --host -c --context -l --log-level --config --tlscacert --tlscert --tlskey -f --file -p --project-name --profile --env-file --project-directory --ansi --progress --parallel --url --connection -n --namespace --kubeconfig --cluster --user --server -s --token');
/** The words after the options. An option that is not known to stand alone is read as one with a value. */
function pastOptions(args, takesValue) {
  let at = 0;
  while (at < args.length && args[at].startsWith('-') && args[at] !== '--') at += takesValue(args[at]) ? 2 : 1;
  return args.slice(args[at] === '--' ? at + 1 : at);
}
const optionValue = (args, name) => { const at = args.findIndex((a) => a === name || a.startsWith(`${name}=`)); return at < 0 ? null : args[at] === name ? args[at + 1] ?? '' : args[at].slice(name.length + 1); };
export const image = (word) => { const [place] = String(word).split('@'); const slash = place.lastIndexOf('/') + 1; return plainName(place.slice(0, slash) + place.slice(slash).split(':')[0]); };

/**
 * The commands a container tool runs: [{ words }] when they are written out, [{ named, words }] when the image is what runs.
 * `opens`: with no words, it gives its input to what the image or the place starts by itself. Every other use of the tool (logs, up, ps, build, get, delete) starts none of the words it is given.
 */
export function inContainer(tool, args) {
  let rest = pastOptions(args, (o) => GLOBAL.has(o));
  const reads = args.some((a) => { const o = a.replace(/=true$/, ''); return o === '--interactive' || o === '--stdin' || (/^-[a-z]+$/.test(o) && o.includes('i')); });
  let composed = tool === 'docker-compose';
  if (rest[0] === 'compose') { composed = true; rest = pastOptions(rest.slice(1), (o) => GLOBAL.has(o)); } else if (rest[0] === 'container') rest = rest.slice(1);
  const [sub, ...after] = rest;
  if (tool === 'kubectl') {
    const from = after.indexOf('--');
    const given = from >= 0 ? after.slice(from + 1) : sub === 'exec' || sub === 'rsh' ? pastOptions(after, (o) => !o.includes('=') && !ALONE.has(o)).slice(1) : [];
    const pulled = optionValue(from >= 0 ? after.slice(0, from) : after, '--image');
    if (!['exec', 'rsh', 'run', 'debug', 'attach'].includes(sub)) return [];
    return [{ words: given, opens: reads || sub === 'rsh' }, ...(pulled === null ? [] : [{ named: image(pulled), words: given }])];
  }
  if (sub === 'attach' || (sub === 'start' && reads)) return [{ words: [], opens: true }];
  if (sub !== 'exec' && sub !== 'run' && sub !== 'create') return [];
  const [place = '', ...words] = pastOptions(after, (o) => !o.includes('=') && !ALONE.has(o));
  const opens = reads || composed;
  if (sub === 'exec') return [{ words, opens }];
  const entry = optionValue(after.slice(0, after.length - words.length), '--entrypoint');
  return [{ words: entry ? [entry, ...words] : words, opens }, { named: image(place), words, ownService: composed }];
}
