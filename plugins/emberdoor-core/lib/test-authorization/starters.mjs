/**
 * What starts another program: a closed list. Data and small readers for command-runs.mjs; nothing here runs.
 *
 *   WRAPPERS    programs whose arguments hold a whole command: the table of lib/starting-programs.mjs, given on from here
 *   TEXTS       options (and words) of other programs whose value is a text that a shell runs
 *   RUNS_ITS_VALUE   variables of the environment that hold a command
 *   inContainer      the commands a container tool runs in a place of its own
 *
 * A program that stands in none of them is taken to start none of its words. That is a choice: an argument, a path or a text is
 * no reason to refuse. So a wrapper that is missing here hides what it starts, which the header of the gate says. Add it with a
 * test in authorization-review-2.test.mjs.
 */
import { plainName } from './programs.mjs';

export { WRAPPERS } from '../starting-programs.mjs';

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
