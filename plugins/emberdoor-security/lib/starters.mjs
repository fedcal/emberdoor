/**
 * What starts another program, and what only names one. Data and small readers for command-runs.mjs; nothing here runs.
 *
 * Three lists. PREFIX: programs whose arguments hold a whole command, so its targets can be read. CONTAINER: tools that run a
 * command in a place of their own. ONLY_NAMES: programs that take words as text, names or files and start none of them. For any
 * other program, a listed name followed by an address or an option (`startsOne`) means that it may be started there: that is
 * refused as unreadable, never guessed.
 */
import { plainName } from './programs.mjs';

/** With their options that take a value. `skip`: words before the command. `runs`: the words that must come first. */
export const PREFIX = {
  sudo: { takes: '-u -g -h -p -C -T -D -R -r -t -U --user --group --host --chdir' }, doas: { takes: '-u -C' }, env: { takes: '-u -C --unset --chdir', split: '-S' },
  nice: { takes: '-n' }, ionice: { takes: '-c -n -p' }, timeout: { takes: '-s -k --signal --kill-after', skip: 1 }, gtimeout: { takes: '-s -k', skip: 1 },
  xargs: { takes: '-I -n -P -L -d -a -E -s' }, stdbuf: { takes: '-i -o -e' }, watch: { takes: '-n -d' }, strace: { takes: '-e -o -p -s -u -E' }, flock: { takes: '-w -E', skip: 1 },
  nohup: {}, setsid: {}, time: {}, command: { asks: /^-[a-zA-Z]*[vV]/ }, builtin: {}, exec: { takes: '-a' }, unbuffer: {}, torsocks: {}, torify: {}, busybox: {}, caffeinate: { takes: '-t -w' },
  proxychains: { takes: '-f' }, proxychains4: { takes: '-f' }, runuser: { takes: '-u -g -G' }, chronic: {}, script: { takes: '-c' }, unshare: {}, nsenter: { takes: '-t' }, chroot: { skip: 1 },
  noglob: {}, nocorrect: {}, arch: {}, pkexec: { takes: '--user' }, taskset: { skip: 1 }, firejail: {}, setpriv: { takes: '--reuid --regid --groups --inh-caps --bounding-set' }, 'systemd-run': { takes: '-u -p -E -M -H --unit --property --setenv --uid --gid --slice --machine --host --description' },
  wsl: { takes: '-d -u --distribution --user --cd --shell-type' }, npx: { takes: '-p --package', packages: true }, bunx: { packages: true }, uvx: { takes: '--from --with -p' }, pipx: { skip: 1 }, 'start-process': { takes: '-WorkingDirectory -Verb -WindowStyle' }, saps: {}, start: {},
};

/** `sh -c` and what is written like it. */
export const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'ash', 'fish', 'su', 'sg']);
/** They run what they are given on their input, or in the file they are told to read. */
export const READS_COMMANDS = new Set(['at', 'batch', 'source', '.', 'crontab']);
export const LANGUAGES = /^(python[\d.]*|py|ruby|perl|node|nodejs|php|deno|bun|[gmn]?awk|osascript|expect|tclsh|lua[\d.]*)$/;
export const STARTS_ANOTHER = /system|popen|subprocess|exec|spawn|`|shell|passthru|proc_open|getline|create_task|\bopen\s*\(/i;
export const PANES = new Set(['tmux', 'screen', 'parallel']);

export const ONLY_NAMES = new Set(('echo printf print grep egrep fgrep rg ag ack sed gsed cat bat less more head tail nl wc sort uniq cut tr tee diff cmp comm jq yq tldr man info apropos whatis which type whereis where hash '
  + 'ls ll eza tree stat file du touch mkdir rmdir rm cp mv ln chmod chown test [ [[ read export declare local set unset cd pushd open code vi vim nano emacs git gh glab apt apt-get apt-cache aptitude dpkg brew dnf yum rpm pacman apk zypper port '
  + 'choco winget scoop snap pip pip3 gem npm pnpm yarn cargo pgrep pkill killall kill ps curl wget logger say gitleaks shellcheck markdownlint write-output write-host write-verbose select-string get-help get-command get-content set-content add-content out-file get-package install-package get-process stop-process systemctl service helm terraform journalctl').split(' '));
/** The words of such a program that make it start another one after all. */
const STILL_RUNS = { git: /^(?:-x|--exec\b|--exec=|bisect|foreach|filter-branch)|^(?:alias|core|diff|merge|pager)\.\S*=|=\s*!/, npm: /^(?:exec|x)$/, pnpm: /^(?:exec|dlx|x)$/, yarn: /^(?:exec|dlx)$/, systemctl: /^(?:re)?start$|^enable$/, service: /^(?:re)?start$/ };
export const onlyNames = (name, args) => ONLY_NAMES.has(name) && !(STILL_RUNS[name] && args.some((a) => STILL_RUNS[name].test(a)));

const FILE_NAME = /\.(?:md|mdx|txt|json|jsonl|js|mjs|cjs|ts|tsx|py|rb|sh|ps1|xml|ya?ml|html?|log|csv|toml|conf|cfg|ini|lock|pdf|png|svg|rs|go|java|c|h)$/i;
/** Does this word look like what follows a scanner: an option, an address, a host name, or something the shell puts there? */
const afterProgram = (word) => /^-./.test(word) || /[$\uFFFE]/.test(word) || /:\/\//.test(word) || /^\d+\.\d+\.\d+\.\d+/.test(word) || /^localhost\b/i.test(word) || /^\[?[0-9a-f]*:[0-9a-f:]+/i.test(word)
  || (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[:/].*)?$/i.test(word) && !FILE_NAME.test(word));
/** The listed program that a row of words seems to start, or undefined. `find` says which program a word names. */
export const startsOne = (words, find) => words.map((w, i) => (afterProgram(words[i + 1] ?? '') ? find(w) : undefined)).find(Boolean);
/** The words of a text that is no shell command: code, a message, a value. */
export const wordsOfText = (text) => String(text).split(/[\s"'`()[\]{};,|&!=#]+/).filter(Boolean);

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
const image = (word) => plainName(String(word).replace(/@.*$/, '').replace(/:[^/]*$/, ''));

/**
 * The commands a container tool runs: [{ words }] when they are written out, [{ named, words }] when the image is what runs.
 * Every other use of the tool (logs, up, ps, build, get, delete) starts none of the words it is given.
 */
export function inContainer(tool, args) {
  let rest = pastOptions(args, (o) => GLOBAL.has(o));
  let composed = tool === 'docker-compose';
  if (rest[0] === 'compose') { composed = true; rest = pastOptions(rest.slice(1), (o) => GLOBAL.has(o)); } else if (rest[0] === 'container') rest = rest.slice(1);
  const [sub, ...after] = rest;
  if (tool === 'kubectl') {
    const from = after.indexOf('--');
    const given = from >= 0 ? after.slice(from + 1) : sub === 'exec' ? pastOptions(after, (o) => !o.includes('=') && !ALONE.has(o)).slice(1) : [];
    const pulled = optionValue(from >= 0 ? after.slice(0, from) : after, '--image');
    return [{ words: given }, ...(pulled === null ? [] : [{ named: image(pulled), words: given }])];
  }
  if (sub !== 'exec' && sub !== 'run' && sub !== 'create') return [];
  const [place = '', ...words] = pastOptions(after, (o) => !o.includes('=') && !ALONE.has(o));
  if (sub === 'exec') return [{ words }];
  const entry = optionValue(after.slice(0, after.length - words.length), '--entrypoint');
  return [{ words: entry ? [entry, ...words] : words }, { named: image(place), words, ownService: composed }];
}

/** Each heredoc that an interpreter reads: its body is code, not a row of commands. An unfinished one goes to the end. */
export function cutCode(text) {
  const lines = text.split('\n');
  const [out, codes] = [[], []];
  for (let i = 0; i < lines.length; i += 1) {
    out.push(lines[i]);
    const mark = /(?<!<)<<(-?)[ \t]*(?:'([^']+)'|"([^"]+)"|\\?([\w.-]+))/.exec(lines[i]);
    if (!mark || !lines[i].split(/[\s;|&()]+/).some((w) => LANGUAGES.test(plainName(w)))) continue;
    const word = mark[2] ?? mark[3] ?? mark[4];
    const body = [];
    for (i += 1; i < lines.length && (mark[1] ? lines[i].replace(/^\t+/, '') : lines[i]) !== word; i += 1) body.push(lines[i]);
    codes.push(body.join('\n'));
  }
  return { text: out.join('\n'), codes };
}
