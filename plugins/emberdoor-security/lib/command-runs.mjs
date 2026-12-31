/**
 * Which programs of an active security test does a command start, and at which targets? Text only: nothing runs, no name is
 * resolved.
 *
 *   mayStart(command, programs)              a cheap look: false means that no listed name is anywhere in it
 *   findRuns(command, { pwsh }, programs, shell)   [{ program, category, targets, problem }]; `problem` says why the targets are not known
 *
 * A name counts only where a shell looks for a command: first in a segment, or after a program that runs another one (sudo,
 * sh -c, wsl, docker run, ssh, xargs, a script language ...). `echo`, `grep`, `apt install` or a heredoc written to a file
 * name a program and start none. When a listed name is there and what will run cannot be read, that is a run with a problem.
 *
 * `shell` holds the readers of the kernel. LIMITS: a renamed program, a script file that starts one, a name put together from
 * pieces or decoded by another program, and general programs (curl, nc) are not seen.
 */
import { plainName } from './programs.mjs';
import { SUBST, expands, markQuoted, unmark } from './quoted-signs.mjs';

const MAX_DEPTH = 6;
/** Programs that run the command after them, with their options that take a value. `skip`: words before that command. */
const PREFIX = {
  sudo: { takes: '-u -g -h -p -C -T -D -R -r -t -U --user --group --host --chdir' }, doas: { takes: '-u -C' }, env: { takes: '-u -C --unset --chdir', split: '-S' },
  nice: { takes: '-n' }, ionice: { takes: '-c -n -p' }, timeout: { takes: '-s -k --signal --kill-after', skip: 1 }, gtimeout: { takes: '-s -k', skip: 1 },
  xargs: { takes: '-I -n -P -L -d -a -E -s' }, stdbuf: { takes: '-i -o -e' }, watch: { takes: '-n -d' }, strace: { takes: '-e -o -p -s -u -E' }, flock: { takes: '-w -E', skip: 1 },
  nohup: {}, setsid: {}, time: {}, command: {}, builtin: {}, exec: { takes: '-a' }, unbuffer: {}, torsocks: {}, torify: {}, busybox: {}, caffeinate: { takes: '-t -w' },
  proxychains: { takes: '-f' }, proxychains4: { takes: '-f' }, runuser: { takes: '-u -g -G' }, chronic: {}, script: { takes: '-c' }, unshare: {}, nsenter: { takes: '-t' }, chroot: { skip: 1 },
  wsl: { takes: '-d -u --distribution --user --cd --shell-type' }, npx: { takes: '-p --package' }, bunx: {}, uvx: { takes: '--from --with -p' }, pipx: { skip: 1 }, 'start-process': { takes: '-WorkingDirectory -Verb -WindowStyle' }, saps: {}, start: {},
};
const CONTAINERS = new Set(['docker', 'podman', 'nerdctl', 'docker-compose', 'kubectl', 'tmux', 'screen', 'parallel']);
const NOT_COMMANDS = new Set(['--name', '-h', '--hostname', '--network', '--net', '-l', '--label', '-e', '--env', '-v', '--volume', '-w', '--workdir', '-u', '--user', '-p', '--publish', '-n', '--namespace', '-c', '-t', '-s']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'ash', 'fish']);
const LANGUAGES = /^(python[\d.]*|py|ruby|perl|node|nodejs|php|deno|bun)$/;
const STARTS_ANOTHER = /system|popen|subprocess|exec|spawn|`|shell/i;
const SSH_TAKES = new Set([...'bcDEeFIiJLlmOopQRSWw'].map((c) => `-${c}`));
const WORDS_BEFORE = new Set(['!', 'if', 'then', 'else', 'elif', 'while', 'until', 'do', '{', '}', 'coproc']);

const bare = (text) => text.replace(/[\\`]\r?\n/g, '').replace(/["'`\\^]/g, '').toLowerCase();
/** Every listed program named in a text, its backslashes read as escapes and as folders. */
const namedIn = (text, programs) => [text, text.replaceAll('\\', '/')]
  .flatMap((t) => bare(t).match(/[a-z0-9][a-z0-9._+-]*/g) ?? []).map((w) => programs.get(plainName(w))).filter(Boolean);
const mentions = (text, programs) => namedIn(text, programs).length > 0;

const HIDDEN = /\$['"]|-e[a-z]*\s+["']?[A-Za-z0-9+/=]{16,}/i;
export function mayStart(command, programs) {
  // A string that spells letters by number, or an encoded PowerShell command, can hold any name.
  if (HIDDEN.test(command)) return true;
  const text = bare(command);
  return [...programs.keys()].some((name) => text.includes(name));
}

/** The program a word names, read with its backslashes as folders and as escapes. */
const programOf = (word, programs) => programs.get(plainName(word)) ?? programs.get(plainName(String(word).replaceAll('\\', '')));

/**
 * Which list of the program an option stands in, and the value it carries itself: "--url=x", or "-ux" for an option of one
 * letter. A value of null is the next word. An option in no list has `list: null`: nobody read what it may name.
 */
function optionOf(spec, arg) {
  const same = spec.dashes === 'either' ? (text) => text.replace(/^--?/, '-') : (text) => text;
  const word = same(arg);
  const inList = (list, test) => spec[list].map(same).find(test);
  for (const list of ['from', 'to', 'takes', 'alone']) if (inList(list, (o) => o === word)) return { list, value: null };
  for (const list of ['from', 'to', 'takes']) {
    const joined = inList(list, (o) => word.startsWith(`${o}=`));
    if (joined) return { list, value: word.slice(joined.length + 1) };
  }
  if (arg.startsWith('--')) return { list: null, value: null };
  if (inList('glued', (o) => word.startsWith(o))) return { list: 'takes', value: '' };
  for (const list of ['from', 'to']) {
    const glued = inList(list, (o) => /^-[A-Za-z]{1,2}$/.test(o) && word.startsWith(o));
    if (glued) return { list, value: word.slice(glued.length) };
  }
  return { list: null, value: null };
}

/** The scripts a program would load, or why they are refused. Each one does what its own kind of test does. */
function scriptsOf({ name, scripts, dashes }, arg, next) {
  if (!scripts) return null;
  const [option, ...joined] = arg.split('=');
  if (option !== scripts.option && !(dashes === 'either' && `-${option}` === scripts.option)) return null;
  const asked = (joined.length ? joined.join('=') : next ?? '').split(',');
  const other = asked.find((s) => !scripts.harmless.includes(s.trim()));
  return { own: joined.length > 0, problem: other === undefined ? null : `the script ${JSON.stringify(other)} of ${name} is not one of those known to do no more than look: ${scripts.harmless.join(', ')}` };
}

/** Words that only ask a program about itself, when they are all it is given ("-h" with a value is the host of nikto). */
const ABOUT_ITSELF = /^(--?help|--?version|-hh?|-V|-Version|-Help)$/;
const NAMES_A_SYSTEM = /:\/\/|\d+\.\d+\.\d+\.\d+/;

/** The targets among the words after a program, by the description of that program. */
export function targetsOf(spec, args) {
  if (args.length === 1 && (spec.reads === 'never' ? /^--(help|version)$/ : ABOUT_ITSELF).test(args[0])) return { harmless: true };
  if (spec.reads === 'none') return { targets: [] };
  if (spec.reads === 'never') return { problem: `the targets of ${spec.name} cannot be read from its command line` };
  const [words, targets] = [[], []];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg.startsWith('-')) { words.push(arg); continue; }
    const scripts = scriptsOf(spec, arg, args[i + 1]);
    if (scripts?.problem) return { problem: scripts.problem };
    if (scripts) { i += scripts.own ? 0 : 1; continue; }
    const { list, value } = optionOf(spec, arg);
    if (list === null) return { problem: `${spec.name} has an option this gate does not know, ${arg.replace(/=.*$/s, '').slice(0, 40)}: it may name another system` };
    if (list === 'from') return { problem: `${spec.name} takes its targets from ${arg}, which is not read here: write them in the command` };
    if (list !== 'alone' && value === null) i += 1;
    if (list === 'to') targets.push(value ?? args[i] ?? '');
  }
  const left = words[0] !== undefined && spec.skip.includes(words[0]) ? words.slice(1) : words;
  const beyond = spec.reads === 'first' ? left.slice(1).find((w) => NAMES_A_SYSTEM.test(w)) : undefined;
  if (beyond !== undefined) return { problem: `${JSON.stringify(beyond.slice(0, 80))} may be a second target of ${spec.name}` };
  if (spec.reads === 'words') targets.push(...left);
  else if (spec.reads === 'first') targets.push(...left.slice(0, 1));
  else if (left.length) return { problem: `${JSON.stringify(left[0])} may be a target of ${spec.name} or not: write each option with its value as one word` };
  // One word may hold several targets with commas between them.
  return targets.length ? { targets: targets.flatMap((t) => t.split(',')).map(systemOf) } : { problem: `no target of ${spec.name} is written in the command` };
}
/** "ssh://192.0.2.3:22" is about the machine 192.0.2.3. A web address stays as it is, with its path. */
const systemOf = (text) => (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) && !/^https?:/i.test(text) ? text.replace(/^[^:]+:\/\//, '').replace(/[:/].*$/, '') : text);

const REDIRECTS = /^(\d*|&)[<>]+[|!&-]?$/;
/**
 * Words without redirections, and without what stands before a command: assignments and the words of a compound one. After a
 * redirection to `$( … )` or `<( … )` the reader starts anew, and further words of the command are lost: SUBST says so.
 */
function commandWords(ws) {
  const parts = ws.flatMap((w) => { const at = w.search(/[<>]/); return at > 0 && !/^(\d+|&)$/.test(w.slice(0, at)) ? [w.slice(0, at), w.slice(at)] : [w]; });
  const out = [];
  for (let i = 0; i < parts.length; i += 1) {
    if (!/^(\d*|&)[<>]/.test(parts[i])) { out.push(parts[i]); continue; }
    if (REDIRECTS.test(parts[i])) i += 1;
    if (parts[i] === undefined || parts[i].endsWith(SUBST)) out.push(SUBST);
  }
  let at = 0;
  while (at < out.length && (WORDS_BEFORE.has(out[at]) || /^[A-Za-z_]\w*\+?=/.test(out[at]))) at += 1;
  return out[at] === 'function' ? commandWords(out.slice(at + 2)) : out.slice(at);
}

export function findRuns(command, { pwsh = false } = {}, programs, shell) {
  const runs = [];
  let dialect = pwsh;
  const add = (spec, args) => {
    const other = args.find((a) => expands(a, dialect));
    const got = other === undefined ? targetsOf(spec, args.map(unmark))
      : { problem: `the shell puts something else in the place of ${JSON.stringify(unmark(other).replaceAll(SUBST, '(...)').slice(0, 80))}, which may be another system: write it out, or in single quotes when it is plain text` };
    if (!got.harmless) runs.push({ program: spec.name, category: spec.category, targets: got.targets ?? [], problem: got.problem ?? null });
  };
  const unread = (text, why) => {
    const [named] = namedIn(text, programs);
    if (named) runs.push({ program: named.name, category: named.category, targets: [], problem: why });
  };

  function words(ws, depth) {
    const [first, ...args] = commandWords(ws);
    if (first === undefined) return;
    const head = unmark(first);
    const spec = programOf(head, programs);
    if (spec) { add(spec, args); return; }
    if (/\s/.test(head)) { read(head, depth + 1); return; }
    const name = plainName(head);
    if (/[${\uFFFE]/.test(first) || name === 'alias') { unread(current, `${head} stands for a command that cannot be read`); return; }
    if (Object.hasOwn(PREFIX, name)) prefixed(PREFIX[name], args, depth);
    else if (SHELLS.has(name) || name === 'su') shellOf(args, depth);
    else if (name === 'pwsh' || name === 'powershell') powershell(args, depth);
    else if (name === 'cmd') { const c = args.findIndex((a) => /^\/[ck]$/i.test(a)); if (c >= 0) read(args.slice(c + 1).join(' '), depth + 1); }
    else if (name === 'eval' || name === 'iex' || name === 'invoke-expression') read(args.join(' '), depth + 1);
    else if (name === 'ssh') afterHost(args, depth);
    else if (name === 'find') args.forEach((a, i) => { if (/^-(exec|execdir|ok|okdir)$/.test(a)) words(args.slice(i + 1), depth + 1); });
    else if (LANGUAGES.test(name)) language(args, depth);
    else if (CONTAINERS.has(name)) anyWord(args, depth);
  }

  function prefixed({ takes = '', skip = 0, split = null }, args, depth) {
    const valued = new Set(takes.split(' '));
    let at = 0;
    let unknown = false;
    while (at < args.length && (args[at].startsWith('-') || /^[A-Za-z_]\w*=/.test(args[at]))) {
      if (split && args[at] === split) { read(args.slice(at + 1).join(' '), depth + 1); return; }
      if (args[at] === '--') { at += 1; break; }
      const known = valued.has(args[at]);
      unknown ||= args[at].startsWith('-') && !known;
      at += known ? 2 : 1;
    }
    const rest = args.slice(at + skip);
    words(rest, depth + 1);
    // After an option this file does not know, the first word may have been its value.
    if (unknown && rest.length > 1 && !programOf(rest[0], programs)) words(rest.slice(1), depth + 1);
  }

  function shellOf(args, depth) {
    const c = args.findIndex((a) => /^-[a-z]*c$/i.test(a) || a === '--command');
    if (c >= 0) { read(args.slice(c + 1).find((a) => !a.startsWith('-')) ?? '', depth + 1); return; }
    // With no script named, it runs what it is given on its input: a pipe, or a text after "<<<".
    if (!args.some((a) => !a.startsWith('-')) || args.includes('-s')) unread(current, 'a shell runs a text that names it');
  }

  function powershell(args, depth) {
    const coded = args.findIndex((a) => /^-e(c|n[a-z]*)?$/i.test(a));
    if (coded >= 0) { read(Buffer.from(args[coded + 1] ?? '', 'base64').toString('utf16le'), depth + 1, true); return; }
    const c = args.findIndex((a) => /^-c(ommand)?$/i.test(a));
    const from = c >= 0 ? c + 1 : args.findIndex((a) => !a.startsWith('-'));
    if (from >= 0) read(args.slice(from).join(' '), depth + 1, true);
  }

  function afterHost(args, depth) {
    let at = 0;
    while (at < args.length && args[at].startsWith('-')) at += SSH_TAKES.has(args[at]) ? 2 : 1;
    read(args.slice(at + 1).join(' '), depth + 1);
  }

  function language(args, depth) {
    const at = args.findIndex((a) => !a.startsWith('-'));
    const flag = at > 0 ? args[at - 1] : '';
    if (/^-(c|e|r|-eval)$/.test(flag)) { if (STARTS_ANOTHER.test(args[at])) unread(args[at], 'a line of code starts it'); return; }
    const spec = at < 0 ? null : programOf(args[at], programs) ?? programOf(args[at].replace(/\.(py|rb|pl|js|php)$/i, ''), programs);
    if (spec) add(spec, args.slice(at + 1));
    else if (at < 0) unread(current, 'an interpreter runs a text that names it');
  }

  /** A container, a pane or a job: an image or a program may stand anywhere among its words. */
  function anyWord(args, depth) {
    for (let i = 0; i < args.length; i += 1) {
      if (NOT_COMMANDS.has(args[i])) { i += 1; continue; }
      if (/\s/.test(args[i])) { read(args[i], depth + 1); continue; }
      if (/^(pull|push|build|rmi|images?|rm|stop|logs|inspect)$/.test(args[i]) && i === 0) return;
      const spec = programOf(args[i], programs) ?? programOf(args[i].replace(/[:@].*$/, ''), programs);
      if (spec) { add(spec, args.slice(i + 1)); return; }
      if (SHELLS.has(plainName(args[i])) || Object.hasOwn(PREFIX, plainName(args[i])) || LANGUAGES.test(plainName(args[i]))) { words(args.slice(i), depth + 1); return; }
    }
  }

  let current = command;
  function read(marked, depth, asPwsh = pwsh) {
    const text = unmark(marked);
    if (!mentions(text, programs) && !HIDDEN.test(text)) return;
    if (depth > MAX_DEPTH) { unread(text, 'it is wrapped too many times to be read'); return; }
    const before = [current, dialect];
    [current, dialect] = [text, asPwsh];
    for (const { text: part } of shell.nestedCommands(asPwsh ? shell.normalisePwsh(text) : text)) {
      for (const reading of shell.quoteReadings(part)) for (const ws of shell.tokenize(markQuoted(part, reading), reading).segments) words(ws, depth);
    }
    [current, dialect] = before;
  }

  // Comments go, and a heredoc written to a file is data. What the kernel cannot tell apart it leaves in, to be judged.
  const plain = pwsh ? shell.withoutPwshComments(command).text : shell.withoutComments(shell.commandRulesText(command)).text.replaceAll('\\\n', '');
  read(plain, 0);
  const seen = new Set();
  return runs.filter((r) => { const k = JSON.stringify(r); return seen.has(k) ? false : seen.add(k); });
}
