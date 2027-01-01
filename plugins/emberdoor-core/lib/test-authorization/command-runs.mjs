/**
 * Which programs of an active security test does a command start, and at which targets? Text only: nothing runs, no name is
 * resolved.
 *
 *   mayStart(command, programs)              a cheap look: false means that no listed name is anywhere in it
 *   findRuns(command, { pwsh }, programs, shell)   [{ program, category, targets, problem, shown }]; `problem` says why the targets are not known,
 *                                          `shown` is the command as a record may keep it
 *
 * ONE RULE, IN THREE STEPS.
 *  1. The program that is really run is looked for: the first word, or the one behind a wrapper of a closed list (starters.mjs).
 *     When it is a listed one, its targets are read with its own table of options, and an option that is not in it may name a target.
 *  2. When a text goes to something that runs it (`sh -c`, `ssh host <text>`, `eval`, a pipe or a heredoc into a shell ...), that
 *     text is judged in the same way. A variable that the command gives a value once, in full, is read. A shell or an
 *     interpreter that is opened with no command runs its input, whatever opened it: opened(). When the text or the name
 *     of the program cannot be read and the command names a listed program anywhere, it is refused, with the reason.
 *  3. A listed name that is only an argument, a path or a text of a program that does not run it is no reason to refuse.
 *
 * `shell` holds the readers of the kernel. LIMITS, not seen: a renamed program, a make target, a script file that this command does
 * not write, a wrapper that is not in the list, the arguments a project gives to its own program (`cargo run -- …`), a name put
 * together from pieces or decoded by another program, and general programs (curl, nc).
 */
import { step } from '../judge-budget.mjs';
import { shownRun, targetsOf } from './program-words.mjs';
import { plainName } from './programs.mjs';
import { SUBST, expands, markAll, markQuoted, unmark } from './quoted-signs.mjs';
import { nestedCommands } from '../nested-commands.mjs';
import { spelledOut } from '../spelled-words.mjs';
import { TEXT_AT, literals, prepare, substitutions, writtenFiles } from './shell-text.mjs';
import { RUNNERS, onlyChecks, valuedOf, AS_USER, BACKTICK_RUNS, CONTAINERS, LANGUAGES, PANES, RUNS_ITS_VALUE, SHELLS, SHELL_TAKES, STARTS_ANOTHER, TEXTS, WRAPPERS, inContainer, inNix, sameAs } from './starters.mjs';

const MAX_DEPTH = 6;
/** Programs that start one another, as in `sudo env nice …`. */
const MAX_WRAPPED = 60;
/** Options of a pane whose value is a name. */
const NOT_COMMANDS = new Set(['-n', '-t', '-s', '-c', '-S', '-r', '-R', '-x']);
const SSH_TAKES = new Set([...'bcDEeFIiJLlmOopQRSWw'].map((c) => `-${c}`));
const WORDS_BEFORE = new Set(['!', 'if', 'then', 'else', 'elif', 'while', 'until', 'do', '{', '}', 'coproc']);
const PWSH_OPERATOR = /^-[ic]?(?:not)?(?:match|eq|ne|like|contains|in|gt|lt|ge|le|replace|split|join|is|as|and|or|f)$/i;
/** Options of a language whose value is code: in the next word, or in the same one. */
const CODE_NEXT = /^-(?:\w*[cerE]|-eval|-print)$/;
const CODE_JOINED = /^--(?:eval|print)=(.+)$/s;
/** A text glued to its option, `-lc"ls a"`: what follows the first of `letters` in a cluster that another sign ends. */
const glued = (word, letters) => { const run = /^-\w*/.exec(word)?.[0] ?? word; const at = run.length < word.length ? run.slice(1).search(letters) : -1; return at < 0 ? undefined : word.slice(at + 2); };
/** `sudo -iu kali`: the last letter of the cluster takes the next word. */
const clustered = (w, word) => /^-[A-Za-z]{2,}$/.test(word) && w.takes.has(`-${word.at(-1)}`) && !w.takes.has(word.slice(0, 2));
/** The commands after each `-exec` of find, up to its `;` or `{} +`. */
function startedByFind(args) {
  const out = [];
  let ws = null;
  args.forEach((a, i) => {
    if (ws && (/^\\?;$/.test(a) || (a === '+' && /\{\}$/.test(unmark(args[i - 1]))))) ws = null;
    else if (ws) ws.push(a);
    else if (/^-(?:exec|execdir|ok|okdir)$/.test(a)) out.push(ws = []);
  });
  return out;
}
const OPENS = new Set(['{', 'if', 'while', 'until', 'for', 'case', 'select']);
const CLOSES = new Set(['}', 'fi', 'done', 'esac']);
const DECLARES = new Set(['export', 'declare', 'typeset', 'local', 'readonly']);
const ASSIGNS = /^([A-Za-z_]\w*)\+?=(.*)$/s;
/** A name of the input. Any number: `bash /dev/fd/3 3<<< …`. */
const IS_INPUT = /^-$|^\/dev\/(?:stdin|fd\/\d+)$/;
const UNREAD = Object.freeze({ unread: true });

/** By name, with or without the version some packages add to it: nmap-7.95. */
const lookUp = (word, programs) => programs.get(plainName(word)) ?? programs.get(plainName(word).replace(/-\d[\d.]*$/, ''));
const bare = (text) => text.replace(/[\\`]\r?\n/g, '').replace(/\$(?=["'])|["'`\\^]/g, '').toLowerCase();
/** The file of a script says the same name: `python3 sqlmap.py`. */
const withoutEnding = (word) => word.replace(/\.(?:py|rb|pl|js|php)$/i, '');
const scriptOrProgram = (word, programs) => lookUp(word, programs) ?? lookUp(withoutEnding(word), programs);
/** The ways a name can stand in a text: escapes dropped, or folders, or a blank as in "\nnmap" and `"a "+"nmap"`; quotes dropped as in n''map, or an end as in -c'nmap'. */
const WAYS = [(t) => t, (t) => t.replaceAll('\\', '/'), (t) => t.replace(/\\[nrtvf]|["'`+]/g, ' ')];
/** Every listed program named in a text as a word of its own. The one reader of names: for what is read, and for what is too long to be read. */
const namedIn = (text, programs) => (step(text.length), [...new Set(WAYS.flatMap((way) => bare(way(text)).match(/[a-z0-9][a-z0-9._+-]*/g) ?? []))])
  .map((w) => scriptOrProgram(w, programs)).filter(Boolean);

/** The command as typed, and with its words, and those of each command inside it, as the program receives them. How a word can be quoted is known in one place: lib/spelled-words.mjs. */
const spellings = (command) => [command, ...[{ text: command }, ...nestedCommands(command)].flatMap((n) => spelledOut(n.text))];
const namedAnyhow = (text, programs) => spellings(text).flatMap((way) => namedIn(way, programs));
/** `$'…'` with a letter written by its number. */
const CODES = /\$'(?:[^'\\]|\\[^0-7xuUc])*\\[0-7xuUc]/;
const ENCODED = /-e[a-z]*\s+["']?[A-Za-z0-9+/=]{16,}/i;
export function mayStart(command, programs) {
  // A string that spells letters by number, or an encoded PowerShell command, can hold any name.
  if (/\$['"]/.test(command) || ENCODED.test(command)) return true;
  const texts = spellings(command).map(bare);
  return [...programs.keys()].some((name) => texts.some((text) => text.includes(name)));
}
/**
 * For a text that is not read further: the listed programs in it as whole words, or `hidden` when its letters are written as
 * codes. `asTyped`: only the text as it stands, which takes little work at any length.
 */
export function wholeNames(command, programs, { asTyped = false } = {}) {
  const [, ...spelled] = asTyped ? [] : spellings(command);
  // Where the words could not be spelled out, the codes still stand in the text.
  const coded = CODES.test(command) && (!spelled.length || spelled.some((text) => CODES.test(text)));
  return { names: [...new Set([command, ...spelled].flatMap((text) => namedIn(text, programs)).map((p) => p.name))], hidden: coded || ENCODED.test(command) };
}

/** The program a word names, read with its backslashes as folders and as escapes. `./sqlmap.py` starts what `python3 sqlmap.py` starts. */
const programOf = (word, programs) => scriptOrProgram(word, programs) ?? scriptOrProgram(String(word).replaceAll('\\', ''), programs);
/** Some listed names are also ordinary words. In this folder, or as a package or a service, they are somebody's own program.
 * With the ending of a script they are not: `python3 fierce.py` is how some of these are started. */
const isOwn = (word, spec) => spec.ordinary && spec.reads !== 'none' && withoutEnding(word) === word && /^\.[/\\][^/\\]+$/.test(word);

const REDIRECTS = /^(\d*|&)[<>]+[|!&-]?$/;
/** Words without redirections; `fed` is the word after `<<<`, true when the input comes from a file. */
function withoutRedirections(ws) {
  // `<( … )` is the path of a file with that output, not an input: `source <(…)`, `BASH_ENV=<(…)`.
  const parts = ws.map((w, i) => (/^(?:[A-Za-z_]\w*=)?<\$\{X\}$/.test(w) && !/^\d*<$/.test(ws[i - 1] ?? '') ? w.replace('<', '') : w)).flatMap((w) => { const at = w.search(/[<>]/); return at > 0 && !/^(\d+|&)$/.test(w.slice(0, at)) ? [w.slice(0, at), w.slice(at)] : [w]; });
  const out = [];
  let fed = null;
  for (let i = 0; i < parts.length; i += 1) {
    if (!/^(\d*|&)[<>]/.test(parts[i])) { out.push(parts[i]); continue; }
    const input = /^\d*<(?!>|&-)/.test(parts[i]);
    const text = /^\d*<<</.test(parts[i]);
    if (REDIRECTS.test(parts[i])) i += 1;
    // After a redirection to `$( … )` or `<( … )` the reader starts anew, and further words are lost: SUBST says so.
    if (parts[i] === undefined || parts[i].endsWith(SUBST)) out.push(SUBST);
    else if (input) fed = text || parts[i].endsWith('/dev/null') ? parts[i].replace(/^\d*<{1,3}/, '') : true;
  }
  return { words: out, fed };
}
/** What stands before the program: the words of a compound command, and assignments, which are given apart. */
function split(ws) {
  let at = 0;
  const given = [];
  for (; at < ws.length; at += 1) {
    if (ws[at] === 'function') at += 1; else if (ASSIGNS.test(ws[at])) given.push(ws[at]); else if (!WORDS_BEFORE.has(ws[at])) break;
  }
  return { given, words: ws.slice(at) };
}

/** What reading one word costs, in the steps of the kernel's budget: one step is one character read. */
const WORK = 20;
/** A backslash at the end of a line joins it to the next one. `\\` at the end of a line is a backslash, and the line ends. */
const joinLines = (text) => text.replace(/\\(\r?\n|[^])/g, (pair, next) => (next.endsWith('\n') ? '' : pair));
/** Shells for which `-n` means: read, and run nothing. */
const ONLY_READS = /^(?:sh|bash|rbash|zsh|dash|ash|ksh|mksh)$/;
/** Variables whose value is a folder, a name or a number of the system, when the command gives them no other. */
const HARMLESS = /\$(?:\{(?:HOME|PWD|OLDPWD|USER|LOGNAME|TMPDIR|UID|HOSTNAME)\}|(?:HOME|PWD|OLDPWD|USER|LOGNAME|TMPDIR|UID|HOSTNAME)(?!\w)|[?$#!](?!\w))/g;

export function findRuns(command, { pwsh = false } = {}, programs, shell) {
  let runs = [];
  /** What was refused without knowing which run it is: said once for each reason. */
  const guesses = new Set();
  let dialect = pwsh;
  let late = 0;
  const isListed = (text) => namedIn(text, programs).length > 0;
  const everywhere = namedAnyhow(command, programs);
  /** A name that is also an ordinary word, such as john, says nothing when it only stands somewhere. */
  const somewhere = everywhere.find((p) => !p.ordinary);
  const vars = pwsh ? new Map() : literals(command);
  const written = writtenFiles(command);
  const proxied = [...command.matchAll(/(?:^|[\s;&|("'])(\w+)=(?=\S)/g)].some(([, name]) => /proxy/i.test(name));

  /** One text read in several ways: a run that two of them see is one run, and two equal runs that one of them sees are two. */
  const readings = (ways, look) => {
    if (ways.length === 1) { look(ways[0]); return; }
    const before = runs;
    const had = new Map();
    const kept = [];
    for (const way of ways) {
      runs = [];
      look(way);
      const now = new Map();
      for (const run of runs) {
        const key = JSON.stringify(run);
        now.set(key, (now.get(key) ?? 0) + 1);
        if (now.get(key) > (had.get(key) ?? 0)) { had.set(key, now.get(key)); kept.push(run); }
      }
    }
    runs = before;
    for (const run of kept) runs.push(run);
  };
  const push = (run) => runs.push(late ? { ...run, problem: run.problem ?? 'it starts later or again, and nobody knows whether that is inside the hours of the permission: start it when it is due' } : run);
  /** `script`: the name is that of a file with the ending of a script, which may be somebody's own. */
  const add = (spec, args, script = false) => {
    if (spec.reads === 'args') {
      const words = args.map(resolve);
      push({ program: spec.name, problem: null, args: words.map((a) => ({ text: unmark(a).replaceAll(SUBST, '(...)'), open: dialect ? expands(a, dialect) : isOpen(a) })), shown: shell.withoutSecrets([spec.name, ...words.map((a) => unmark(a).replaceAll(SUBST, '(...)'))].join(' ')).slice(0, 1000) });
      return;
    }
    const got = targetsOf(spec, args.map(unmark));
    if (got.harmless) return;
    const other = args.find((a) => expands(a, dialect));
    const problem = other !== undefined ? `the shell puts something else in the place of ${JSON.stringify(unmark(other).replaceAll(SUBST, '(...)').slice(0, 80))}, which may be another system: write it out, or in single quotes when it is plain text`
      : proxied ? 'a variable of this command names a proxy, which is another system' : got.problem ?? null;
    push({ program: spec.name, category: spec.category, targets: problem ? [] : got.targets, problem, ...(script ? { script } : {}), shown: shownRun(spec, args.map((a) => unmark(a).replaceAll(SUBST, '(...)')), shell.withoutSecrets) });
  };
  /** What will run cannot be read, and a listed program is named: in this text, or anywhere in the command. */
  const unread = (text, why) => {
    const named = namedIn(text, programs)[0] ?? somewhere ?? namedAnyhow(text, programs)[0];
    if (!named) return;
    const guess = { program: named.name, category: named.category, targets: [], problem: `${why}, and the command names it: write the command out where it runs`, shown: shownRun(named, null) };
    if (!guesses.has(JSON.stringify(guess))) { guesses.add(JSON.stringify(guess)); push(guess); }
  };

  const resolve = (word) => word.replace(/\$(?:\{([A-Za-z_]\w*)\}|([A-Za-z_]\w*))/g, (all, braced, plain) => {
    const value = braced === 'X' ? all : vars.get(braced ?? plain) ?? all;
    step(value.length); // a long value used many times makes a text longer than the command
    return value;
  });
  const isOpen = (text) => /[$`]/.test(text.replace(HARMLESS, '')) || text.includes(SUBST);

  /** Step 2: a text, still marked, that something runs. */
  function evaluate(marked, depth, { asPwsh = dialect, input = null, comments = true } = {}) {
    const text = resolve(marked);
    if (dialect ? text.includes('$') : isOpen(text)) unread(unmark(text), 'the text that a program is given to run is not written out');
    const plain = unmark(text);
    read(asPwsh ? shell.withoutPwshComments(plain).text : comments ? asRead(plain) : joinLines(plain), depth + 1, { asPwsh, input });
  }
  /**
   * A text inside the command is made ready as the command itself was: an apostrophe in a comment, or in a heredoc, opens no quote.
   * Where prepare() loses its way, the comments are still taken out.
   */
  const asRead = (text) => {
    const ready = prepare(text, isListed, texts);
    return ready.lost ? shell.withoutComments(joinLines(shell.withoutComments(text).text)).text : ready.text;
  };
  /** What a program is given on its input, when it runs it. */
  function evaluateInput(input, depth) {
    if (input === null) return;
    if (input.unread) unread('', 'what a program is given to run on its input cannot be read here');
    else evaluate(input.text, depth);
  }
  /** Something is started with these words. With none, it opens a shell, or the interpreter of an image, that runs its input. */
  function opened(ws, depth, input, { image = '', idle = false } = {}) {
    if (ws.length === 1 && ws[0] === '-') language('python', ws, depth, input);
    else if (ws.length) words(ws, depth + 1, input);
    else if (LANGUAGES.test(image)) language(image, [], depth, input);
    else if (!idle) evaluateInput(input, depth);
  }
  function inputOf(fed) {
    if (fed === null) return null;
    if (fed === true) return UNREAD;
    if (unmark(fed) === '/dev/null') return { text: '' };
    const doc = fed.length === 1 ? texts[fed.charCodeAt(0) - TEXT_AT] : undefined;
    return { text: doc ? (doc.quoted ? markAll(doc.body) : doc.body) : fed };
  }
  /** What the program before a pipe writes, when that can be told. */
  function outputOf(ws, input) {
    const { words: plain } = withoutRedirections(ws);
    const [name = '', ...args] = split(plain).words;
    const first = plainName(unmark(name));
    if (first === 'echo') {
      const from = args.findIndex((a) => !/^-[neE]+$/.test(a));
      return { text: (from < 0 ? [] : args.slice(from)).join(' ').replaceAll('\\n', '\n') };
    }
    if (first === 'printf' && args.length) return { text: (args.length === 1 ? args : args.slice(1)).join('\n').replaceAll('\\n', '\n') };
    if ((first === 'cat' && args.every((a) => a === '-')) || first === 'tee') return input ?? UNREAD;
    return UNREAD;
  }

  function words(ws, depth, input = null) {
    // Every way deeper leads through here, also those that try several readings of one command.
    step(WORK * (ws.length + 1));
    if (depth > MAX_WRAPPED) { unread(ws.map(unmark).join(' '), 'it is wrapped too many times to be read'); return; }
    const { given, words: [first, ...args] } = split(ws);
    for (const g of given) environment(g, depth);
    if (first === undefined) return;
    const known = resolve(first);
    if (known !== first) { words([...known.trim().split(/\s+/), ...args], depth, input); return; }
    // `{sudo,ls}` are two words.
    const parted = !dialect && /(?<!\$)\{[^{}]*,/.test(first) ? shell.expandBraces(first) : [];
    if (parted?.length > 1) { words([...parted, ...args], depth, input); return; }
    // zsh reads =nmap as the path of nmap.
    const head = unmark(first).replace(/^=(?=\w)/, '');
    const spec = programOf(head, programs);
    // What only looks after the program itself. With an input it may have been given systems.
    if (spec && input === null && args.length === 1 && spec.itself?.includes(unmark(args[0]))) return;
    if (spec) { if (!isOwn(head, spec)) add(spec, args, withoutEnding(head) !== head); if (spec.reads !== 'args') return; }
    if (head === '[' || head === '[[') return;
    // PowerShell: `$x = "nmap"` and `$_ -match "nmap"` are values, `$x = nmap 192.0.2.5` is a run.
    if (dialect && args[0] === '=') { if (args.length > 2) words(args.slice(1), depth, input); return; }
    if (dialect && (first.startsWith('@') || (first.startsWith('$') && (!args.length || PWSH_OPERATOR.test(args[0]))))) return;
    const place = Math.max(first.lastIndexOf('/'), first.lastIndexOf('\\'));
    if (expands(first.slice(place + 1)) && !(dialect && /^\$\{X\}/.test(first))) { unread(ws.map(unmark).join(' '), `${JSON.stringify(head.replaceAll(SUBST, '(...)').slice(0, 60))} stands for a command that is not written out`); return; }
    if (written.has(head.split('/').at(-1))) { unread('', 'it runs a file that this same command writes'); return; }
    // A backslash parts folders, or it is an escape: `su\do` starts sudo.
    const names = dialect ? [head] : [head.replaceAll('\\', ''), head];
    readings([...new Set(names.map(plainName))], (name) => dispatch(name, args, depth, input));
  }

  /** `NAME=value` in front of a command, or after export: some variables hold a command. */
  function environment(word, depth) {
    const [, name, value] = ASSIGNS.exec(word) ?? [];
    if (name && RUNS_ITS_VALUE.test(name)) evaluate(value.replace(/^\|/, ''), depth);
    if (name === 'BASH_ENV' || name === 'ENV') scriptOf([value], null, depth);
  }

  function dispatch(called, given, depth, input) {
    const [name, args] = sameAs(called, given);
    const plain = args.map(unmark);
    // PowerShell: a program given a block, such as Invoke-Command { … }, runs it.
    if (dialect) args.forEach((a, i) => { if (a.startsWith('{')) words([a.slice(1), ...args.slice(i + 1)].filter(Boolean), depth + 1); });
    const told = Object.hasOwn(TEXTS, name) ? TEXTS[name](args) : [];
    for (const text of told) evaluate(text, depth, { input });
    if (AS_USER.has(name) && !(name === 'runuser' && plain.some((a) => /^(?:-u|--user)/.test(a)))) shellOf(args, depth, input, name);
    else if (name === 'direnv' && plain[0] === 'allow' && written.has('.envrc')) unread('', 'it runs a file that this same command writes');
    else if (WRAPPERS.has(name) && !(name === 'bun' && plain[0] !== 'x')) wrapped(WRAPPERS.get(name), args, depth, told.length ? null : input);
    else if (name === 'nix-shell') { if (!told.length) evaluateInput(input, depth); }
    else if (DECLARES.has(name)) args.forEach((a) => environment(a, depth));
    else if (SHELLS.has(name)) { if (!ONLY_READS.test(name) || !readsOnly(plain)) shellOf(args, depth, input); }
    else if (name === 'eval' || name === 'iex' || name === 'invoke-expression') { if (args.length) evaluate(args.join(' '), depth); else evaluateInput(input, depth); }
    else if (name === 'ssh' || name === 'autossh') afterHost(args, depth, input);
    else if (name === 'xargs' || name === 'parallel') fromInput(name, args, depth, input);
    else if (name === 'find') startedByFind(args).forEach((ws) => words(ws, depth + 1));
    else if (Object.hasOwn(CONTAINERS, name)) container(CONTAINERS[name], args, depth, input);
    else if (name === 'nix') inNix(args).forEach((ws) => opened(ws, depth, input));
    else if (/^coverage\d*$/.test(name)) scriptBehind(RUNNERS.coverage, args, depth, input);
    else if (LANGUAGES.test(name)) language(name, args, depth, input);
    else if (PANES.has(name)) pane(args, depth);
    else if (name === 'source' || name === '.') { if (args.length) scriptOf(args, input, depth); }
    else if (name === 'at' || name === 'batch' || name === 'crontab') { if (!plain.includes('-l')) { late += 1; if (args.some((a) => written.has(unmark(a).split('/').at(-1)))) unread('', 'it runs a file that this same command writes'); else evaluateInput(input, depth); late -= 1; } } else if (name === 'make' && plain.some((a, i) => a === '-' && /^-f$|^--file$/.test(plain[i - 1] ?? ''))) evaluateInput(input, depth);
    else if (name === 'pwsh' || name === 'powershell') powershell(args, depth, input);
    else if (name === 'cmd') { const c = args.findIndex((a) => /^\/[ck]$/i.test(a)); if (c >= 0) evaluate(args.slice(c + 1).join(' '), depth, { comments: false }); else evaluateInput(input, depth); }
  }
  /** `bash -n a.sh`: the options before the first word say so. A shell that talks to a person runs all the same, and `+n` takes it back. */
  function readsOnly(plain) {
    const end = plain.findIndex((a) => !a.startsWith('-'));
    const options = end < 0 ? plain : plain.slice(0, end);
    return options.some((a) => /^-[a-zA-Z]*n[a-zA-Z]*$/.test(a)) && !options.some((a) => /^-[a-zA-Z]*i/.test(a)) && !plain[end]?.startsWith('+');
  }

  /** A file of commands: judged only when this command writes it, or when it is the input under another name. */
  function scriptOf([file, ...args], input, depth) {
    // `bash scripts/deploy.sh`: only who lists its own commands lists a script by its name.
    const spec = file === undefined ? undefined : programOf(unmark(file), programs);
    if (spec?.reads === 'args') add(spec, args);
    if (file === undefined || IS_INPUT.test(file)) evaluateInput(input, depth);
    else if (file.includes(SUBST) || file.includes('${X}')) unread('', 'it runs the output of another command');
    else if (written.has(unmark(file).split('/').at(-1))) unread('', 'it runs a file that this same command writes');
  }

  function container(name, args, depth, input) {
    const parts = inContainer(name, args.map((a) => (/^-/.test(a) ? a : resolve(a))));
    const image = parts.find((p) => p.named !== undefined)?.named;
    for (const { words: ws, named, ownService, opens } of parts) {
      if (named === undefined) { opened(ws, depth, input, { image, idle: !opens }); continue; }
      const spec = programOf(named, programs);
      if (spec && !(ownService && spec.ordinary)) add(spec, ws);
    }
  }

  function wrapped(w, args, depth, input) {
    if (w.asks?.test(args[0] ?? '')) return;
    let rest = w.home ? args.filter((a) => a !== '~') : args;
    if (w.after && !w.at.length) { const from = args.indexOf(w.after); if (from < 0) return; rest = args.slice(from + 1).filter((a) => a !== '--args'); }
    const lateNow = w.late || (w.lateWhen && args.some((a) => w.lateWhen.test(a)));
    late += lateNow ? 1 : 0;
    const starts = [];
    let at = 0;
    let dashed = false;
    const options = () => {
      while (at < rest.length && ((rest[at].startsWith('-') && rest[at] !== '-') || ASSIGNS.test(rest[at]))) {
        if (w.split && rest[at] === w.split) { evaluate(rest.slice(at + 1).join(' '), depth); at = rest.length; return; }
        if (rest[at] === '--') { at += 1; dashed = true; return; }
        if (ASSIGNS.test(rest[at])) environment(rest[at], depth);
        const known = w.takes2.has(rest[at]) ? 3 : w.takes.has(rest[at]) || clustered(w, rest[at]) ? 2 : 1;
        // After an option that is not in the table, the next word may be its value, or the program already.
        if (known === 1 && !w.whole && rest[at].startsWith('-') && !rest[at].includes('=') && rest[at + 2] !== undefined && !rest[at + 1].startsWith('-')) starts.push(at + 2);
        at += known;
      }
    };
    options();
    for (const step of w.at) { if (!step.test(rest[at] ?? '')) { late -= lateNow ? 1 : 0; return; } at += 1; options(); }
    if (w.may?.test(rest[at] ?? '')) { at += 1; options(); }
    readings([at, ...(rest[at] === undefined || programOf(unmark(resolve(rest[at])), programs) ? [] : starts)], (from) => {
      const ws = rest.slice(from + (w.place && dashed ? 0 : w.skip));
      // `gcloud compute ssh vm --zone z`: options may also stand behind the name of the place.
      let past = 0;
      while (w.skip && !dashed && w.takes.has(ws[past])) past += 2;
      ws.splice(0, past);
      const inner = ws[0] === '--' ? ws.slice(1) : w.place && ws[1] === '--' ? ws.slice(2) : ws;
      if (w.place && !dashed && inner.length === 1) evaluateInput(input, depth);
      // One word with blanks in it is a text: watch 'nmap …', heroku run "nmap …".
      if (inner.length === 1 && /\s/.test(unmark(inner[0]))) evaluate(inner[0], depth, { input });
      else if (!(w.packages && programOf(inner[0] ?? '', programs)?.ordinary)) opened(inner, depth, input, w);
    });
    late -= lateNow ? 1 : 0;
  }

  function shellOf(args, depth, input, opener = null) {
    for (let i = 0; i < args.length; i += 1) {
      const a = args[i];
      if ((/^-[a-z]+$/i.test(a) && /c/i.test(a)) || /^--(?:session-|init-)?command$/i.test(a)) { evaluate(args.slice(i + 1).find((w) => !w.startsWith('-')) ?? '', depth, { input }); return; }
      const joined = /^--(?:session-|init-)?command=(.+)$/is.exec(a)?.[1] ?? glued(a, /c/i);
      if (joined !== undefined) { evaluate(joined, depth, { input }); return; }
    }
    args.forEach((a, i) => { if (/^--(?:rcfile|init-file)$/.test(a)) scriptOf([args[i + 1]], null, depth); });
    const left = args.filter((a, i) => !/^[-+]/.test(a) && !SHELL_TAKES.has(args[i - 1]) && !(opener && args[i - 1] === '-s'));
    // `sg docker "nmap …"`: a group, then a text. `su - kali x`: a user, then a script.
    const rest = opener ? left.slice(1) : left;
    if (opener === 'sg' && rest.length) evaluate(rest.join(' '), depth, { input });
    // With no script named, it runs what it is given on its input.
    else if (!rest.length || (!opener && args.includes('-s'))) evaluateInput(input, depth); else scriptOf(rest, input, depth);
  }

  function powershell(args, depth, input) {
    const coded = args.findIndex((a) => /^-e(c|n[a-z]*)?$/i.test(a));
    if (coded >= 0) { read(Buffer.from(args[coded + 1] ?? '', 'base64').toString('utf16le'), depth + 1, { asPwsh: true }); return; }
    const c = args.findIndex((a) => /^-c(ommand)?$/i.test(a));
    const from = c >= 0 ? c + 1 : args.findIndex((a) => !a.startsWith('-'));
    if (from < 0 || args[from] === '-') evaluateInput(input, depth); else evaluate(args.slice(from).join(' '), depth, { asPwsh: true });
  }

  function afterHost(args, depth, input) {
    let at = 0;
    const options = () => { while (at < args.length && args[at].startsWith('-') && args[at] !== '--') at += SSH_TAKES.has(args[at]) ? 2 : 1; };
    options();
    at += 1;
    options();
    const text = args.slice(args[at] === '--' ? at + 1 : at).join(' ');
    if (text) evaluate(text, depth, { input }); else evaluateInput(input, depth);
  }

  /** xargs and parallel put words of their input into a command. Those words are not read: SUBST stands for them. */
  function fromInput(name, args, depth, input) {
    let holder = name === 'parallel' ? '{}' : null;
    let at = 0;
    while (at < args.length && unmark(args[at]).startsWith('-')) {
      const o = unmark(args[at]);
      if (/^-[IJ]$/.test(o)) { holder = unmark(args[at + 1] ?? '{}'); at += 2; continue; }
      if (/^-I./.test(o)) holder = o.slice(2); else if (o === '-i' || o.startsWith('--replace')) holder = o.split('=')[1] ?? '{}';
      at += /^-(?:[nPLdaEsj]|-jobs|-max-args|-max-procs|-delimiter|-arg-file|-joblog)$/.test(o) ? 2 : 1;
    }
    const given = args.slice(at);
    const colons = given.findIndex((a) => /^::::?\+?$/.test(a));
    const ws = colons < 0 ? given : given.slice(0, colons);
    const filled = holder ? ws.map((a) => unmark(a).split(holder).join(SUBST) === unmark(a) ? a : markAll(unmark(a)).split(markAll(holder)).join(SUBST)) : ws;
    if (!ws.length) { if (name === 'parallel') { if (colons < 0) evaluateInput(input, depth); else given.slice(colons + 1).forEach((t) => evaluate(t, depth)); } return; }
    words(filled.some((a) => a.includes(SUBST)) ? filled : [...filled, SUBST], depth + 1);
  }

  /** Code of another language is no shell text. It runs something when it holds a way to start a program. */
  function code(text, name) {
    if (STARTS_ANOTHER.test(text) || (BACKTICK_RUNS.test(name) && text.includes('`'))) {
      const named = namedIn(text, programs)[0];
      if (named) unread(text, 'a line of code may start it');
    }
  }
  function language(name, args, depth, input) {
    const plain = args.map(unmark);
    const line = (marked = '') => {
      const text = resolve(marked);
      if (/^\$\{?\w+\}?$|^\uFFFE$/.test(text)) unread('', 'the code that a program is given to run is not written out');
      code(unmark(text), name);
    };
    if (/awk$/.test(name)) { plain.forEach((a) => code(a, name)); return; }
    // What these two are given without an ending is a task of the project, not a file.
    const tasks = /^(?:deno|bun)$/.test(name);
    if (tasks && plain[0] === 'eval') { args.slice(1).forEach(line); return; }
    if (tasks && plain[0] === 'run') { language(name, args.slice(1), depth, input); return; }
    let told = false;
    const valued = valuedOf(name);
    for (let i = 0; i < args.length; i += 1) {
      const a = plain[i];
      if (IS_INPUT.test(a)) break;
      if (!a.startsWith('-')) {
        if (!told && !(i > 0 && plain.slice(0, i).every((o) => onlyChecks(name, o)))) scriptNamed(args, plain, i, depth, input, tasks);
        return;
      }
      // `ruby -I lib wpscan.rb`, `perl -Ilib nikto.pl`: a value, and the script stands behind it.
      if (valued.has(a)) { i += 1; continue; }
      if (/^-\w./.test(a) && valued.has(a.slice(0, 2))) continue;
      const joined = CODE_JOINED.exec(args[i])?.[1] ?? glued(args[i], /[cerEp]/);
      if (joined !== undefined) line(joined);
      else if (CODE_NEXT.test(a) || (a === '-p' && /^node/.test(name))) { i += 1; line(args[i]); }
      told ||= joined !== undefined || CODE_NEXT.test(a);
    }
    if (told) return;
    if (input?.unread) unread('', 'the code that a program is given to run cannot be read here');
    else if (input) code(unmark(input.text), name);
  }
  /** `python3 sqlmap.py …` and `python3 -m sqlmap …` run it; in `node --test-name-pattern nmap` the name is a value. */
  function scriptNamed(args, plain, at, depth, input, tasks) {
    const own = withoutEnding(plain[at]);
    const isScript = own !== plain[at] || (at === 0 && !tasks) || /^-\w$/.test(plain[at - 1]);
    const spec = isScript ? programOf(plain[at], programs) : undefined;
    const runner = plain[at - 1] === '-m' && Object.hasOwn(RUNNERS, plain[at]) ? RUNNERS[plain[at]] : null;
    if (runner) scriptBehind(runner, args.slice(at + 1), depth, input);
    else if (spec) add(spec, args.slice(at + 1), own !== plain[at]); else if (plain[at - 1] !== '-m') scriptOf(args.slice(at), input, depth);
  }

  /** `coverage run sqlmap.py`, `python3 -m pdb -c continue sqlmap.py`: past the options of what runs the script. */
  function scriptBehind({ at: verb, takes }, args, depth, input) {
    const plain = args.map(unmark);
    if (verb && plain[0] !== verb) return;
    let i = verb ? 1 : 0;
    while (i < plain.length && plain[i].startsWith('-') && plain[i] !== '-m') i += takes.has(plain[i]) ? 2 : 1;
    if (plain[i] === '-m') i += 1;
    if (i < plain.length) scriptNamed(args, plain, i, depth, input, plain[i - 1] !== '-m');
  }

  /** A pane: its command is one text, or the first word that is no option and no name of the pane. */
  function pane(args, depth) {
    for (let i = 0; i < args.length; i += 1) {
      if (NOT_COMMANDS.has(args[i])) { i += 1; continue; }
      if (/\s/.test(unmark(args[i])) || isOpen(args[i])) { evaluate(args[i], depth); continue; }
      const name = plainName(unmark(args[i]));
      if (programOf(args[i], programs) || SHELLS.has(name) || AS_USER.has(name) || WRAPPERS.has(name) || Object.hasOwn(CONTAINERS, name) || LANGUAGES.test(name) || name === 'ssh') { words(args.slice(i), depth + 1); return; }
    }
  }

  // The body of a function is given an input where it is called, which is not followed.
  const defines = /(?:^|[\s;&|{}])(?:function\s+[\w-]+|[\w-]+\s*\(\s*\))\s*(?:\(\s*\)\s*)?[{(]/.test(command);
  const { text: whole, texts } = pwsh ? { text: shell.withoutPwshComments(command).text, texts: [] } : prepare(command, isListed);
  /** Step 1 for each command of a text. `input` is what the text itself is given, for a shell in it that reads its input. */
  function read(text, depth, { asPwsh = dialect, input = null } = {}) {
    if (depth > MAX_DEPTH) { unread(text, 'it is wrapped too many times to be read'); return; }
    const before = dialect;
    dialect = asPwsh;
    const parts = shell.nestedCommands(asPwsh ? shell.normalisePwsh(text) : text);
    const feeds = text.includes('>(');
    for (const [n, { text: part }] of parts.entries()) {
      // `tee >(sh)`: what the shell in there is given cannot be told.
      let given = input ?? (feeds && n < parts.length - 1 ? UNREAD : null);
      readings(shell.quoteReadings(part), (reading) => {
        const { segments, meta } = shell.tokenize(markQuoted(part, { ...reading, pwsh: asPwsh }), reading);
        let previous = null;
        // A block takes its input for all it holds: `… | if x; then sh; fi`, `{ sh; } <<< …`.
        const ofBlock = segments.filter((ws) => CLOSES.has(ws[0])).map((ws) => inputOf(withoutRedirections(ws).fed)).find(Boolean) ?? null;
        let carried = ofBlock;
        segments.forEach((ws, i) => {
          const { words: plain, fed } = withoutRedirections(ws);
          if (CLOSES.has(ws[0])) carried = ofBlock;
          if (defines && (ws[0] === '{' || ws[0] === 'function')) carried ??= UNREAD;
          const mine = inputOf(fed) ?? (meta[i - 1]?.end === '|' ? previous : carried ?? given ?? (ws[0] === 'coproc' ? UNREAD : null));
          // `exec <<< …`: from here on it is the input of every command.
          if (fed !== null && plain.length === 1 && plain[0] === 'exec') given = mine;
          if (OPENS.has(ws[0])) carried = mine;
          words(plain, depth, mine);
          previous = outputOf(ws, mine);
        });
      });
    }
    dialect = before;
  }

  read(whole, 0);
  // In a heredoc without quotes the shell runs what stands in `$( … )`, whoever the text is for.
  for (const doc of texts) if (!doc.quoted) for (const inner of substitutions(doc.body)) read(asRead(inner), 1);
  // The permission is judged now. What waits first may start when it is over.
  const waits = /(?:^|[\s;&|('"/])(?:start-|u)?sleep\s+\S/i.test(whole);
  return waits ? runs.map((r) => ({ ...r, problem: r.problem ?? 'the command waits before or between its runs, so nobody knows whether it starts inside the hours of the permission: start it when it is due' })) : runs;
}
