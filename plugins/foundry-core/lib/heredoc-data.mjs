/**
 * Which heredoc bodies of a bash command are DATA, so that the command rules of guard-bash do
 * not read their text as commands (issue #166).
 *
 * `cat > notes.md <<'EOF'` followed by a line that says `rm -rf build` writes that line to a
 * file; it deletes nothing. The nine Bash rules used to read the body as commands and deny it.
 * A heredoc fed to `bash`, piped to `sh`, or written to a script the same call then runs IS
 * executed, and telling the two apart from a command string is only safe in one direction. So
 * the answer here is all or nothing, and it leans to "judged":
 *
 * A body is data only when ALL of this holds, for the whole Bash call:
 *  1. the call parses under the small grammar below, with nothing left over;
 *  2. every heredoc is attached to `cat`, `tee` or a bare redirection;
 *  3. the call has one of two shapes. A call that WRITES FILES: every command, pipes included, is
 *     on a short list of commands that cannot run text or a file (FILE_SAFE), and the call holds
 *     no `$( … )` at all, so a body cannot come back as the arguments of `rm` or `chmod`, straight
 *     from a substitution or through the file it was written to. A call that BUILDS A MESSAGE
 *     (`git commit -m "$(cat <<'EOF' … )"`): nothing is redirected to a file, and every command is
 *     on MESSAGE_SAFE or is one of the git and gh subcommands of MESSAGE_TOOLS;
 *  4. for a heredoc with an UNQUOTED delimiter, the body holds no `$`, backtick or backslash:
 *     the shell expands such a body, so `$(rm -rf x)` in it runs, and a backslash-newline can
 *     end it earlier than this file would think.
 * When any of them fails, the command is returned unchanged and judged in full, exactly as it
 * was before. The whole safety of this file is one property: a line it removes is a line the
 * shell does not run, and whose text reaches no command that acts on it. That holds only as far
 * as this reader and the shell agree on where a body starts and ends. Three disagreements were
 * found and closed after the first version (a delimiter word ended by a carriage return, a `<<`
 * inside `${ … }` or `$[ … ]`, a body returned through `$( … )`), each with a test, and the
 * grammar is kept small so that what it does not model is refused, not guessed.
 *
 * The grammar refuses, on purpose, what would let the shell and this file disagree: a comment
 * (`cat > f # <<EOF` opens no heredoc in bash), a backtick, a process substitution, arithmetic
 * (`$((1<<2))`, `(( … ))`, `$[ … ]`), every `$` expansion but `$NAME`, `${NAME}` and the
 * one-character parameters (bash reads `${x:-…}` as one word whatever it holds, quotes and `<<`
 * included), a subscript (`$x[…]`) or a bracket inside a word, ANSI-C quoting, a `case`
 * terminator, a function definition, a delimiter that is not one plain word (`<<E"O"F`), a
 * heredoc that is never terminated, a line that ends inside a quote or a substitution while a
 * body is pending, and a control character or a space bash does not split on (a carriage
 * return, a no-break space). Measured against bash 5.3 and zsh 5.9 on 2026-12-08.
 *
 * Bash only. PowerShell has no heredoc; its here-strings are read by lib/shell-pwsh.mjs.
 * What a data heredoc WRITES is still judged: lib/shell-writes.mjs reads the full command, so
 * the target meets the protected-path rule and the body meets the secret scan, and
 * lib/switchboard-write.mjs still sees a target that is Foundry's own configuration.
 *
 * Linear in the command's length. Node standard library only; reads nothing from disk.
 */

import { riskyVariable } from './program-environment.mjs';

/**
 * `<<`, an optional `-`, then one plain delimiter word, quoted as a whole or not at all, and
 * ended by what ends a word in bash: a space, a tab, a newline or an operator. Not `\s`: a
 * carriage return, a form feed or a no-break space is an ordinary character to bash, so
 * `<<EOF\rX` has the delimiter `EOF\rX`, and reading `EOF` there would put the end of the body
 * on a different line than bash does.
 */
const WORD_END = '(?=[ \\t\\n;|&<>)]|$)';
const DELIMITER = new RegExp(`^<<(-?)[ \\t]*(?:'([A-Za-z0-9_]+)'|"([A-Za-z0-9_]+)"|\\\\([A-Za-z0-9_]+)|([A-Za-z0-9_]+))${WORD_END}`);
const OPERATOR_LOOKAHEAD = 128;
const FD_DUPLICATE = new RegExp(`^(?:\\d+-?|-)${WORD_END}`);
/** Bash splits words on space, tab and newline. Any other space or control character is refused. */
const ODD_SPACE = /[\s\u0000-\u001f\u007f\u0085\u200b-\u200f\u2028\u2029\ufeff]/;
/**
 * The expansions that are one plain token: `$NAME`, `${NAME}`, a one-character parameter, and
 * zsh's `$#NAME`, `$+NAME`, `$^NAME`, `$=NAME`, `$~NAME`. Sticky: matched at an index.
 */
const SIMPLE_EXPANSION = /\$(?:[#+^=~]{0,2}[A-Za-z_]\w*|\{[A-Za-z_]\w*\}|[?!#$@*0-9-])/y;

/** What a heredoc may be attached to. '' is a bare redirection (`> file <<EOF`). */
const CONSUMERS = new Set(['cat', 'tee', '']);
/** Commands that cannot run their arguments, their standard input or a file. */
const FILE_SAFE = new Set(['cat', 'tee', 'echo', 'printf', 'cd', 'pwd', 'ls', 'mkdir', 'touch', 'cp', 'mv', 'rm', 'chmod',
  'wc', 'head', 'tail', 'true', 'false', ':', 'test', '[', 'sleep', 'date', 'basename', 'dirname']);
/**
 * A message built from a heredoc: `git commit -m "$(cat <<'EOF' … )"`. git and gh run hooks and
 * configured programs, so they are allowed only when the call redirects nothing to a file: a
 * call that writes `.git/hooks/pre-commit` and then commits is judged in full.
 */
const MESSAGE_SAFE = new Set(['cat', 'echo', 'printf', 'cd', 'pwd', 'true', 'false', ':']);
const MESSAGE_TOOLS = Object.freeze({
  git: new Set(['add', 'commit', 'tag', 'status', 'diff', 'log', 'show', 'rev-parse', 'branch']),
  gh: new Set(['issue', 'pr']),
});
/** The lists, for the generated gate pages (site/scripts/gen-gates.mjs): documentation cannot drift from them. */
export const HEREDOC_SAFE_COMMANDS = Object.freeze([...FILE_SAFE]);
export const HEREDOC_MESSAGE_COMMANDS = Object.freeze([...MESSAGE_SAFE]);
export const HEREDOC_MESSAGE_TOOLS = Object.freeze(Object.fromEntries(Object.entries(MESSAGE_TOOLS).map(([tool, subs]) => [tool, Object.freeze([...subs])])));
const ASSIGNMENT = /^[A-Za-z_]\w*\+?=/;
/** What the shell still expands in the body of a heredoc with an unquoted delimiter. */
const EXPANDS = /[$`\\]/;
const NOT_A_FILE = /^\/dev\/null$/;

const newCommand = () => ({ words: [], toFile: false, targets: [], heredocs: [] });

/**
 * One pass over the command: its simple commands (at every nesting level) and its heredocs.
 * `ok` is false, with `why`, as soon as something outside the grammar is met.
 */
function scan(cmd) {
  const commands = [];
  const heredocs = [];
  const stack = []; // "'", '"', or { kind: '$(' | '(', command, word, awaiting }
  let command = newCommand();
  let word = null; // { text, plain }
  let awaiting = null; // 'in' | 'out': the next word is a redirection operand
  let pending = []; // heredocs opened on this line: { heredoc, depth }
  let substitutions = 0; // how many `$( … )` the call holds
  let why = null;
  const fail = (reason) => { why = why ?? reason; };

  const startWord = (plain) => { if (!word) word = { text: '', plain: true }; if (!plain) word.plain = false; };
  const endWord = () => {
    if (!word) return;
    if (awaiting === 'out' && !NOT_A_FILE.test(word.text)) { command.toFile = true; command.targets.push(word.text); }
    if (!awaiting) command.words.push(word);
    awaiting = null;
    word = null;
  };
  const endCommand = () => {
    endWord();
    awaiting = null;
    if (command.words.length || command.toFile || command.heredocs.length) commands.push(command);
    command = newCommand();
  };
  // A file descriptor glued to an operator (`2>`, `3<<EOF`) is not a word of the command.
  const beforeOperator = () => { if (word && /^\d+$/.test(word.text) && word.plain) word = null; else endWord(); };
  const open = (kind) => {
    stack.push({ kind, command, word, awaiting });
    command = newCommand(); word = null; awaiting = null;
  };
  const close = () => {
    endCommand();
    const frame = stack.pop();
    ({ command, word, awaiting } = frame);
    if (frame.kind === '$(') { startWord(false); word.text += '$()'; }
  };
  /**
   * A `$` outside single quotes, at `at`. Returns how many characters it consumed (0 after a
   * failure). `$(` opens a substitution. Every expansion bash reads as one word whatever it holds
   * is refused: a `<<` or a quote inside `${x:-…}`, `$[…]` or `$x[…]` is not what it looks like.
   */
  const expansion = (at, quoted) => {
    if (cmd[at + 1] === '(') {
      if (cmd[at + 2] === '(') { fail('arithmetic'); return 0; }
      startWord(false); open('$('); substitutions += 1;
      return 2;
    }
    SIMPLE_EXPANSION.lastIndex = at;
    const m = SIMPLE_EXPANSION.exec(cmd);
    if (m) {
      if (cmd[at + m[0].length] === '[') { fail('a subscript'); return 0; }
      startWord(false); word.text += m[0];
      return m[0].length;
    }
    const next = cmd[at + 1];
    if (next === '{' || next === '[' || (!quoted && (next === "'" || next === '"'))) { fail('an expansion other than $NAME or ${NAME}'); return 0; }
    startWord(false); word.text += '$';
    return 1;
  };
  const readBodies = (from) => {
    let at = from;
    for (const { heredoc, depth } of pending) {
      if (depth !== stack.length) { fail('a line that ends inside a substitution while a heredoc body is pending'); break; }
      heredoc.bodyStart = at;
      let terminated = false;
      while (at < cmd.length) {
        const nl = cmd.indexOf('\n', at);
        const end = nl === -1 ? cmd.length : nl;
        const line = cmd.slice(at, end);
        const next = nl === -1 ? cmd.length : nl + 1;
        if ((heredoc.strip ? line.replace(/^\t+/, '') : line) === heredoc.delim) {
          heredoc.body = cmd.slice(heredoc.bodyStart, at);
          heredoc.bodyEnd = next;
          terminated = true;
          at = next;
          break;
        }
        at = next;
      }
      if (!terminated) { fail('a heredoc that is never terminated'); break; }
    }
    pending = [];
    return at;
  };

  let i = 0;
  while (i < cmd.length && !why) {
    const ch = cmd[i];
    const top = stack[stack.length - 1];
    if (top === "'") {
      if (ch === "'") stack.pop(); else { if (ch === '\n' && pending.length) fail('a line that ends inside a quote while a heredoc body is pending'); word.text += ch; }
      i += 1;
    } else if (top === '"') {
      if (ch === '\\' && i + 1 < cmd.length) { word.text += cmd[i + 1]; i += 2; }
      else if (ch === '"') { stack.pop(); i += 1; }
      else if (ch === '`') fail('a backtick substitution');
      else if (ch === '$') i += expansion(i, true);
      else { if (ch === '\n' && pending.length) fail('a line that ends inside a quote while a heredoc body is pending'); word.text += ch; i += 1; }
    } else if (ch === '\\') {
      if (cmd[i + 1] === '\n') { if (pending.length) fail('a line continuation while a heredoc body is pending'); i += 2; }
      else { startWord(false); word.text += cmd[i + 1] ?? ''; i += 2; }
    } else if (ch === "'" || ch === '"') {
      startWord(false); stack.push(ch); i += 1;
    } else if (ch === '`') {
      fail('a backtick substitution');
    } else if (ch === '$') {
      i += expansion(i, false);
    } else if (ch === '[' && word) {
      fail('a bracket inside a word');
    } else if (ch === '#' && !word) {
      fail('a comment');
    } else if (ch === '<') {
      if (cmd.startsWith('<<<', i)) { beforeOperator(); awaiting = 'in'; i += 3; }
      else if (cmd[i + 1] === '<') {
        const m = DELIMITER.exec(cmd.slice(i, i + OPERATOR_LOOKAHEAD));
        // A match that runs to the end of the window may be the start of a longer word.
        if (!m || (m[0].length === OPERATOR_LOOKAHEAD && i + OPERATOR_LOOKAHEAD < cmd.length)) { fail('a heredoc delimiter that is not one plain word'); break; }
        beforeOperator();
        const heredoc = { strip: m[1] === '-', quoted: m[5] === undefined, delim: m[2] ?? m[3] ?? m[4] ?? m[5], owner: command, body: '', bodyStart: -1, bodyEnd: -1 };
        command.heredocs.push(heredoc);
        heredocs.push(heredoc);
        pending.push({ heredoc, depth: stack.length });
        i += m[0].length;
      } else if (cmd[i + 1] === '(') fail('a process substitution');
      else if (cmd[i + 1] === '&') { beforeOperator(); i += 2; i += (FD_DUPLICATE.exec(cmd.slice(i, i + 16)) || [''])[0].length; }
      else if (cmd[i + 1] === '>') { beforeOperator(); awaiting = 'out'; i += 2; }
      else { beforeOperator(); awaiting = 'in'; i += 1; }
    } else if (ch === '>' || (ch === '&' && cmd[i + 1] === '>')) {
      if (cmd[i + 1] === '(') { fail('a process substitution'); break; }
      beforeOperator();
      i += ch === '&' ? 2 : 1;
      if (cmd[i] === '>') i += 1;
      if (cmd[i] === '|') i += 1;
      awaiting = 'out';
      if (cmd[i] === '&') {
        i += 1;
        const dup = FD_DUPLICATE.exec(cmd.slice(i, i + 16));
        if (dup && dup[0].length < 16) { i += dup[0].length; awaiting = null; }
      }
    } else if (ch === '\n') {
      endCommand();
      i = pending.length ? readBodies(i + 1) : i + 1;
    } else if (ch === ';') {
      if (cmd[i + 1] === ';' || cmd[i + 1] === '&') fail('a case terminator'); else { endCommand(); i += 1; }
    } else if (ch === '|') {
      endCommand(); i += cmd[i + 1] === '|' || cmd[i + 1] === '&' ? 2 : 1;
    } else if (ch === '&') {
      endCommand(); i += cmd[i + 1] === '&' ? 2 : 1;
    } else if (ch === '(') {
      if (cmd[i + 1] === '(') fail('arithmetic');
      else if (word || command.words.length || awaiting) fail('a function definition or a parenthesis the gate does not parse');
      else { open('('); i += 1; }
    } else if (ch === ')') {
      if (top && typeof top === 'object') { close(); i += 1; } else fail('an unbalanced parenthesis');
    } else if (ch === ' ' || ch === '\t') {
      endWord(); i += 1;
    } else if (ODD_SPACE.test(ch)) {
      fail('a control character or a space that is not a space to bash');
    } else {
      startWord(true); word.text += ch; i += 1;
    }
  }
  if (!why) {
    endCommand();
    if (stack.length) fail('an unbalanced quote or parenthesis');
    else if (pending.length) fail('a heredoc that is never terminated');
  }
  return { ok: !why, why, commands, heredocs, substitutions };
}

/** The command's name as typed, '' for a bare redirection, null when it cannot be trusted. */
function nameOf(command) {
  if (!command.words.length) return '';
  const first = command.words[0];
  if (!first.plain || ASSIGNMENT.test(first.text)) return null;
  return first.text;
}

const shown = (command) => (nameOf(command) === null ? command.words[0].text.slice(0, 40) : nameOf(command));
const fileSafe = (command) => { const n = nameOf(command); return n === '' || (n !== null && FILE_SAFE.has(n)); };
function messageSafe(command) {
  const n = nameOf(command);
  if (n === null || command.toFile) return false;
  if (MESSAGE_SAFE.has(n)) return true;
  const sub = command.words[1];
  return Boolean(MESSAGE_TOOLS[n] && sub && sub.plain && MESSAGE_TOOLS[n].has(sub.text));
}

/**
 * Read the heredocs of a bash command.
 *
 * @param {string} command the command as the Bash tool received it
 * @returns {{ data: boolean, why: string, heredocs: Array<{ delim: string, quoted: boolean, body: string, exempt: boolean }>, text: string }}
 *   `data` says whether any body was taken out; `why` names the reason when none was; `text` is
 *   what the command rules read: the command without the bodies that are data.
 */
export function readHeredocs(command) {
  const cmd = String(command);
  const unchanged = (why) => ({ data: false, why, heredocs: [], text: cmd });
  if (!cmd.includes('<<')) return unchanged('no heredoc');
  const { ok, why, commands, heredocs, substitutions } = scan(cmd);
  if (!ok) return unchanged(`judged in full: ${why}`);
  if (!heredocs.length) return unchanged('no heredoc');
  const wrongConsumer = heredocs.find((h) => !CONSUMERS.has(nameOf(h.owner)));
  if (wrongConsumer) return unchanged(`judged in full: a heredoc is fed to \`${shown(wrongConsumer.owner)}\`, not to cat, tee or a redirection`);
  const writesFiles = substitutions === 0 && commands.every(fileSafe);
  const buildsMessage = commands.every(messageSafe);
  if (!writesFiles && !buildsMessage) {
    const other = commands.find((c) => !fileSafe(c) && !messageSafe(c)) ?? (substitutions ? null : commands.find((c) => !fileSafe(c)));
    return unchanged(other
      ? `judged in full: \`${shown(other)}\` is not on the list of commands that cannot run text or a file`
      : 'judged in full: a `$( … )` beside a heredoc, in a call that is not only a message for git or gh');
  }
  const read = heredocs.map((h) => ({ ...h, exempt: h.quoted || !EXPANDS.test(h.body) }));
  let text = '';
  let from = 0;
  for (const h of read.filter((r) => r.exempt)) {
    text += cmd.slice(from, h.bodyStart);
    from = h.bodyEnd;
  }
  text += cmd.slice(from);
  const exempt = read.some((h) => h.exempt);
  return {
    data: exempt,
    why: exempt ? '' : 'judged in full: an unquoted delimiter, and the body holds a `$`, a backtick or a backslash the shell expands',
    heredocs: read.map(({ delim, quoted, body, exempt: e }) => ({ delim, quoted, body, exempt: e })),
    text,
  };
}

/** The text the command rules of guard-bash read: the command without its data heredoc bodies. */
export const commandRulesText = (command) => readHeredocs(command).text;

/* ------------------------------------------------ text stored for a later read (issue #272) */

/** Commands that only read or print, whatever text reaches them. `tee` is checked by its operands. */
const STORES = new Set(['cat', 'tee', '', 'echo', 'pwd', 'true', 'false', ':', 'cd', 'mkdir', 'ls', 'wc', 'head', 'tail', 'grep', 'diff', 'stat', 'jq',
  'test', '[', 'sleep', 'date', 'basename', 'dirname']);
const GIT_LOOKS = new Set(['status', 'log', 'rev-parse']);
/** `gh issue` and `gh pr` subcommands that leave the working tree and the repository's hooks alone. */
const GH_FILES = { issue: new Set(['create', 'comment', 'edit', 'view', 'list', 'close']), pr: new Set(['comment', 'edit', 'view', 'list', 'close']) };
const DATA_FILE = /\.(?:json|jsonl|ndjson|txt|md|csv|tsv|log)$/i;
/** Source files too, for a call in which nothing runs a file. */
const TEXT_FILE = /\.(?:json|jsonl|ndjson|txt|md|csv|tsv|log|[cm]?[jt]s|[jt]sx|mdx|py|html|css)$/i;
const RUNNERS = new Set(['node', 'python3', 'python']);
/** The script as the first argument: an option in its place (`-r FILE`, `-e`) is not read here. */
const SCRIPT = /^(?:\$\w+|\$\{\w+\})?[\w./~@+][\w./~@+-]*\.(?:[cm]?js|py)$/;
const PLAIN_VALUE = /^([A-Za-z_]\w*)=(?:[\w./~][\w./:@%+~-]*)?$/;
/** Variables that make a program load or run a file: the ones of lib/program-environment.mjs, and the runners' own. */
const LOADS = /^(?:NODE_\w+|PYTHON\w*|PATH|IFS|HOME|CDPATH|GH_\w+|XDG_\w+)$/i;

function runsScript(command) {
  const name = nameOf(command);
  if (!RUNNERS.has(name)) return false;
  // `node --test FILE…`: every word after it is a test file, so no option can load another one.
  if (name === 'node' && command.words[1]?.text === '--test') return command.words.length > 2 && command.words.slice(2).every((w) => SCRIPT.test(w.text));
  return SCRIPT.test(command.words[1]?.text ?? '');
}
const files = (command) => nameOf(command) === 'gh' && command.words.slice(1, 3).every((w) => w.plain)
  && Object.hasOwn(GH_FILES, command.words[1]?.text ?? '') && GH_FILES[command.words[1].text].has(command.words[2]?.text);
function passive(command) {
  const name = nameOf(command);
  if (name === null) return command.words.every((w) => { const m = PLAIN_VALUE.exec(w.text); return m !== null && !LOADS.test(m[1]) && !riskyVariable(m[1]); });
  if (name === 'git') return Boolean(command.words[1]?.plain) && GIT_LOOKS.has(command.words[1].text);
  return STORES.has(name) || runsScript(command) || files(command);
}

/**
 * The command without the heredoc bodies it only stores or files: a list of commands for a later
 * test, a fixture beside a `gh issue create`. readHeredocs() refuses such a call as soon as it runs
 * `node` or `gh`, and the configuration gate then read each stored line as a command (issue #272).
 *
 * A body is taken out only when every command of the call is known, by the grammar of scan(), not
 * to run it: each one prints, looks, files an issue or runs a script by name; each heredoc feeds
 * `cat`, `tee`, a redirection or `gh`; the shell expands nothing in it; and each file written has the name of
 * a text file no program loads by itself (no hook, Makefile or git configuration). A call that
 * runs a script may write data files only, so the script is not one of them. What that script does
 * with the data is as unseen as the script itself (docs/adr/0008, rule 4). The rest of the call,
 * the names of the written files included, is still judged.
 */
export function withoutStoredText(command) {
  if (!command.includes('<<')) return command;
  const { ok, commands, heredocs } = scan(command);
  if (!ok || !heredocs.length || !commands.every(passive)) return command;
  if (!heredocs.every((h) => (h.quoted || !EXPANDS.test(h.body)) && (CONSUMERS.has(nameOf(h.owner)) || files(h.owner)))) return command;
  const written = commands.flatMap((c) => [...c.targets, ...(nameOf(c) === 'tee' ? c.words.slice(1).map((w) => w.text).filter((t) => t !== '-a') : [])]);
  const named = commands.some(runsScript) ? DATA_FILE : TEXT_FILE;
  if (!written.every((t) => NOT_A_FILE.test(t) || (named.test(t) && !t.includes('$()')))) return command;
  let text = '';
  let from = 0;
  // The end word stays: without it the next reader would take what follows for the body.
  const lastLine = (h) => command.slice(h.bodyStart, h.bodyEnd).replace(/\n$/, '').split('\n').pop();
  for (const h of heredocs) { text += `${command.slice(from, h.bodyStart)}${lastLine(h)}\n`; from = h.bodyEnd; }
  return text + command.slice(from);
}

/** Stands for a heredoc body in the text splitHeredocs() returns, followed by its index. */
export const BODY_MARK = '\uE0D0';

/**
 * The heredocs written outside quotes, taken out of the command: `{ text, bodies }`, where each
 * `<<WORD` of `text` is now `<<< MARK<index>` and `bodies[index]` is `{ body, expands }`. Unlike
 * readHeredocs() this says nothing about which bodies are data: the caller judges each one with the
 * command it feeds (lib/layer-command.mjs). Where this reader and the shell could disagree on what
 * opens a heredoc (a comment, arithmetic, `${…}`, a delimiter that is not one plain word, a body
 * with no end) nothing is taken out, and the body is read as commands.
 */
export function splitHeredocs(command) {
  const whole = { text: command, bodies: [] };
  if (!command.includes('<<')) return whole;
  const bodies = [];
  let out = '';
  let pending = [];
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    if (ch === '\\') { out += command.slice(i, i + 2); i += 1; continue; }
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      while (j < command.length && command[j] !== ch) j += ch === '"' && command[j] === '\\' ? 2 : 1;
      out += command.slice(i, j + 1);
      if (pending.length && command.slice(i, j).includes('\n')) return whole;
      i = j;
      continue;
    }
    if (ch === '\n' && pending.length) {
      let at = i + 1;
      for (const { tabs, word, index } of pending) {
        const lines = [];
        for (;;) {
          if (at >= command.length) return whole;
          const end = command.indexOf('\n', at);
          const line = command.slice(at, end === -1 ? command.length : end);
          at = end === -1 ? command.length : end + 1;
          if ((tabs ? line.replace(/^\t+/, '') : line) === word) break;
          lines.push(line);
        }
        bodies[index].body = lines.join('\n');
      }
      pending = [];
      out += '\n';
      i = at - 1;
      continue;
    }
    if (ch === '<' && command[i + 1] === '<') {
      if (command[i + 2] === '<') { out += '<<<'; i += 2; continue; }
      const m = DELIMITER.exec(command.slice(i, i + OPERATOR_LOOKAHEAD));
      const line = command.slice(command.lastIndexOf('\n', i) + 1, i);
      if (!m || /(?:^|\s)#|\(\(|\$\[|\$\{[^}]*$/.test(line)) return whole;
      const quoted = m[2] ?? m[3] ?? m[4];
      pending.push({ tabs: m[1] === '-', word: quoted ?? m[5], index: bodies.length });
      out += `<<< ${BODY_MARK}${bodies.length} `;
      bodies.push({ body: '', expands: quoted === undefined });
      i += m[0].length - 1;
      continue;
    }
    out += ch;
  }
  return pending.length ? whole : { text: out, bodies };
}

const MESSAGE = /"\$\(cat <<-?[ \t]*'([A-Za-z0-9_]+)'\n([\s\S]*?)\n[ \t]*\1\n\s*\)"/;
/** Text in which every quote closes and nothing is escaped, expanded, commented or defined. */
const PLAIN_BEFORE = /^(?:[^'"\\#`(){}$]|"[^"\\$`]*"|'[^']*')*$/;
const TAKES_MESSAGE = /^\s*(?:git\s+(?:commit|tag)|gh\s+(?:pr|issue|release))\s(?:[^'"]|"[^"]*"|'[^']*')*$/;
const MAX_MESSAGES = 8;

/**
 * The command without the messages of `git commit -m "$(cat <<'EOF' … )"` and its `gh` forms: text
 * git and GitHub store and nobody runs, where an apostrophe or a path would be read as shell. Taken
 * out only where the words before it leave no doubt that the shell reads the quotes the same way.
 */
export function withoutMessages(command) {
  let done = '';
  let rest = command;
  for (let i = 0; i < MAX_MESSAGES; i += 1) {
    const m = MESSAGE.exec(rest);
    if (!m) break;
    const before = done + rest.slice(0, m.index);
    if (!PLAIN_BEFORE.test(before) || !TAKES_MESSAGE.test(before.split(/&&|\|\||[;|&\n]/).pop())) break;
    done = `${before}"message"`;
    rest = rest.slice(m.index + m[0].length);
  }
  return done + rest;
}
