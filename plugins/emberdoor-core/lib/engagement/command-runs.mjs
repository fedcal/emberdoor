/**
 * Which programs of an active security test does a command start, and at which targets? Text only: nothing runs, no name is
 * resolved.
 *
 *   mayStart(command, programs)              a cheap look: false means that no listed name is anywhere in it
 *   findRuns(command, { pwsh }, programs, shell)   [{ program, category, targets, problem, shown }]; `problem` says why the targets are not known,
 *                                          `shown` is the command as a record may keep it
 *
 * A name counts only where a shell looks for a command: first in a segment, or after a program that runs another one (sudo,
 * sh -c, wsl, docker exec, ssh, xargs, a script language ...). `echo`, `grep`, `apt install` or a heredoc written to a file
 * name a program and start none. When a listed name is there and what will run cannot be read, that is a run with a problem.
 *
 * `shell` holds the readers of the kernel. LIMITS, not seen: a renamed program, a script file or a make target that starts one, a
 * name put together from pieces or decoded by another program, general programs (curl, nc), a service or an image under another
 * name, and a program whose name is also an ordinary word (list `ordinary` of the data) behind a wrapper this file does not know.
 */
import { shownRun, targetsOf } from './program-words.mjs';
import { plainName } from './programs.mjs';
import { LANGUAGES, PANES, PREFIX, READS_COMMANDS, SHELLS, STARTS_ANOTHER, cutCode, inContainer, onlyNames, startsOne, wordsOfText } from './starters.mjs';
import { SUBST, expands, markQuoted, unmark } from './quoted-signs.mjs';

const MAX_DEPTH = 6;
/** Options of a pane or a job whose value is a name. */
const NOT_COMMANDS = new Set(['-n', '-t', '-s', '-c', '-S', '-j', '--jobs']);
const SSH_TAKES = new Set([...'bcDEeFIiJLlmOopQRSWw'].map((c) => `-${c}`));
const WORDS_BEFORE = new Set(['!', 'if', 'then', 'else', 'elif', 'while', 'until', 'do', '{', '}', 'coproc']);

/** By name, with or without the version some packages add to it: nmap-7.95. */
const lookUp = (word, programs) => programs.get(plainName(word)) ?? programs.get(plainName(word).replace(/-\d[\d.]*$/, ''));
const bare = (text) => text.replace(/[\\`]\r?\n/g, '').replace(/["'`\\^]/g, '').toLowerCase();
/** Every listed program named in a text, its backslashes read as escapes and as folders. */
const namedIn = (text, programs) => [text, text.replaceAll('\\', '/')]
  .flatMap((t) => bare(t).match(/[a-z0-9][a-z0-9._+-]*/g) ?? []).map((w) => lookUp(w, programs)).filter(Boolean);
const mentions = (text, programs) => namedIn(text, programs).length > 0;

const HIDDEN = /\$['"]|-e[a-z]*\s+["']?[A-Za-z0-9+/=]{16,}/i;
export function mayStart(command, programs) {
  // A string that spells letters by number, or an encoded PowerShell command, can hold any name.
  if (HIDDEN.test(command)) return true;
  const text = bare(command);
  return [...programs.keys()].some((name) => text.includes(name));
}

/** The program a word names, read with its backslashes as folders and as escapes. */
const programOf = (word, programs) => lookUp(word, programs) ?? lookUp(String(word).replaceAll('\\', ''), programs);
/** Some listed names are also ordinary words. In this folder, or as a package or a service, they are somebody's own program. */
const isOwn = (word, spec) => spec.ordinary && spec.reads !== 'none' && /^\.[/\\][^/\\]+$/.test(word);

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
    if (!got.harmless) runs.push({ program: spec.name, category: spec.category, targets: got.targets ?? [], problem: got.problem ?? null, shown: shownRun(spec, args.map((a) => unmark(a).replaceAll(SUBST, '(...)')), shell.withoutSecrets) });
  };
  const unread = (text, why) => {
    const [named] = namedIn(text, programs);
    if (named) runs.push({ program: named.name, category: named.category, targets: [], problem: why, shown: shownRun(named, null) });
  };

  function words(ws, depth) {
    const [first, ...args] = commandWords(ws);
    if (first === undefined) return;
    const head = unmark(first);
    const spec = programOf(head, programs);
    if (spec && isOwn(head, spec)) return;
    if (spec) { add(spec, args); return; }
    if (/\s/.test(head)) { read(head, depth + 1); return; }
    const name = plainName(head);
    if (/[${\uFFFE]/.test(first) || name === 'alias') { unread(current, `${head} stands for a command that cannot be read`); return; }
    if (Object.hasOwn(PREFIX, name)) prefixed(PREFIX[name], args, depth);
    else if (SHELLS.has(name)) shellOf(args, depth);
    else if (READS_COMMANDS.has(name)) { if (!args.some((a) => /^[^-/]/.test(a)) || name === 'at') unread(current, `${name} runs a text that names it`); }
    else if (name === 'trap') read(args[0] ?? '', depth + 1);
    else if (name === 'pwsh' || name === 'powershell') powershell(args, depth);
    else if (name === 'cmd') { const c = args.findIndex((a) => /^\/[ck]$/i.test(a)); if (c >= 0) read(args.slice(c + 1).join(' '), depth + 1); }
    else if (name === 'eval' || name === 'iex' || name === 'invoke-expression') read(args.join(' '), depth + 1);
    else if (name === 'ssh') afterHost(args, depth);
    else if (name === 'find') args.forEach((a, i) => { if (/^-(exec|execdir|ok|okdir)$/.test(a)) words(args.slice(i + 1), depth + 1); });
    else if (LANGUAGES.test(name)) language(args, depth);
    else if (['docker', 'podman', 'nerdctl', 'docker-compose', 'kubectl'].includes(name)) container(name, args, depth);
    else if (PANES.has(name)) anyWord(args, depth);
    else if (!onlyNames(name, args)) stranger(head, args);
  }

  /** The same, for the words of a text or of an unknown program: a name that is also an ordinary word says nothing there. */
  const clearly = (w) => { const spec = programOf(w, programs); return spec?.ordinary ? undefined : spec; };

  /** A program this file knows nothing about. It may start what it is given, so what looks like a run is refused. */
  function stranger(head, args) {
    const plain = args.map(unmark);
    const found = startsOne(plain, (w) => clearly(w.split('#').at(-1))) ?? startsOne(plain.flatMap((a) => (/\s/.test(a) ? wordsOfText(a) : [])), clearly)
      ?? (/^\w+\s*=?\s*!|=!/.test(plain.join(' ')) ? namedIn(plain.join(' '), programs)[0] : undefined);
    if (found) runs.push({ program: found.name, category: found.category, targets: [], shown: shownRun(found, null), problem: `${JSON.stringify(head.slice(0, 40))} may start it, and what it does with its words is not known here` });
  }

  function container(name, args, depth) {
    for (const { words: ws, named, ownService } of inContainer(name, args)) {
      const spec = named === undefined ? undefined : programOf(named, programs);
      if (named === undefined) words(ws, depth + 1);
      else if (spec && !(ownService && spec.ordinary)) add(spec, ws);
    }
  }

  /** Code of another language. It is no shell text, so only two things are looked for: a way to start a program, or a run written out. */
  function code(text) {
    const found = startsOne(wordsOfText(text), clearly);
    if (found || STARTS_ANOTHER.test(text)) unread(text, 'a line of code may start it');
  }

  function prefixed({ takes = '', skip = 0, split = null, asks = null, packages = false }, args, depth) {
    if (asks && asks.test(args[0] ?? '')) return;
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
    if (packages && programOf(rest[0] ?? '', programs)?.ordinary) return;
    words(rest, depth + 1);
    // After an option this file does not know, the first word may have been its value.
    if (unknown && rest.length > 1 && !programOf(rest[0], programs)) words(rest.slice(1), depth + 1);
  }

  function shellOf(args, depth) {
    const c = args.findIndex((a) => /^-[a-z]*c$/i.test(a) || a === '--command');
    if (c >= 0) { read(args.slice(c + 1).find((a) => !a.startsWith('-')) ?? '', depth + 1); return; }
    // With no script named, it runs what it is given on its input: a pipe, or a text after "<<<".
    if ((!args.some((a) => !a.startsWith('-')) || args.includes('-s')) && /[|<]/.test(current)) unread(current, 'a shell runs a text that names it');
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
    if (/^-(\w*[cer]|-eval)$/.test(flag)) { code(unmark(args[at])); return; }
    const spec = at < 0 ? null : programOf(args[at], programs) ?? programOf(args[at].replace(/\.(py|rb|pl|js|php)$/i, ''), programs);
    if (spec) add(spec, args.slice(at + 1));
    else if (at < 0) { if (!codes.length) code(current); } else code(args.map(unmark).join(' '));
  }

  /** A pane or a job: a program may stand anywhere among its words. */
  function anyWord(args, depth) {
    for (let i = 0; i < args.length; i += 1) {
      if (NOT_COMMANDS.has(args[i])) { i += 1; continue; }
      if (/\s/.test(args[i])) { read(args[i], depth + 1); continue; }
      const name = plainName(args[i]);
      if (programOf(args[i], programs) || SHELLS.has(name) || Object.hasOwn(PREFIX, name) || LANGUAGES.test(name)) { words(args.slice(i), depth + 1); return; }
    }
  }

  // Comments go, and a heredoc written to a file is data. What the kernel cannot tell apart it leaves in, to be judged.
  const plain = pwsh ? shell.withoutPwshComments(command).text : shell.withoutComments(shell.commandRulesText(command)).text.replaceAll('\\\n', '');
  const { text: rest, codes } = pwsh ? { text: plain, codes: [] } : cutCode(plain);
  let current = rest;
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

  read(rest, 0);
  for (const body of codes) code(body);
  // The permission is judged now. What waits first may start when it is over.
  const waits = /(?:^|[\s;&|('"/])(?:start-|u)?sleep\s+\S|(?:^|[\s;&|(])(?:at|batch)(?:\s|$)/i.test(rest);
  const judged = waits ? runs.map((r) => ({ ...r, problem: r.problem ?? 'the command waits before or between its runs, so nobody knows whether it starts inside the hours of the permission: start it when it is due' })) : runs;
  const seen = new Set();
  return judged.filter((r) => { const k = JSON.stringify(r); return seen.has(k) ? false : seen.add(k); });
}
