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
 * body is pending, a control character or a space bash does not split on (a carriage
 * return, a no-break space), and a backslash that ends a line anywhere but in a quoted heredoc body:
 * the shell joins the two lines before it looks for words, so `<\` and `<` are one `<<`.
 * Measured against bash 5.3 and zsh 5.9 on 2026-12-08.
 *
 * Bash only. PowerShell has no heredoc; its here-strings are read by lib/shell-pwsh.mjs.
 * What a data heredoc WRITES is still judged: lib/shell-writes.mjs reads the full command, so
 * the target meets the protected-path rule and the body meets the secret scan, and
 * lib/switchboard-write.mjs still sees a target that is Emberdoor's own configuration.
 *
 * Linear in the command's length. Node standard library only; reads nothing from disk.
 */
import { step } from './judge-budget.mjs';


/**
 * `<<`, an optional `-`, then one plain delimiter word, quoted as a whole or not at all, and
 * ended by what ends a word in bash: a space, a tab, a newline or an operator. Not `\s`: a
 * carriage return, a form feed or a no-break space is an ordinary character to bash, so
 * `<<EOF\rX` has the delimiter `EOF\rX`, and reading `EOF` there would put the end of the body
 * on a different line than bash does.
 */
const WORD_END = '(?=[ \\t\\n;|&<>)]|$)';
export const DELIMITER = new RegExp(`^<<(-?)[ \\t]*(?:'([A-Za-z0-9_]+)'|"([A-Za-z0-9_]+)"|\\\\([A-Za-z0-9_]+)|([A-Za-z0-9_]+))${WORD_END}`);
export const OPERATOR_LOOKAHEAD = 128;
const FUNCTION = /^[A-Za-z_][\w-]*$/;
const FD_DUPLICATE = new RegExp(`^(?:\\d+-?|-)${WORD_END}`);
/** Bash splits words on space, tab and newline. Any other space or control character is refused. */
const ODD_SPACE = /[\s\u0000-\u001f\u007f\u0085\u200b-\u200f\u2028\u2029\ufeff]/;
/**
 * The expansions that are one plain token: `$NAME`, `${NAME}`, a one-character parameter, and
 * zsh's `$#NAME`, `$+NAME`, `$^NAME`, `$=NAME`, `$~NAME`. Sticky: matched at an index.
 */
const SIMPLE_EXPANSION = /\$(?:[#+^=~]{0,2}[A-Za-z_]\w*|\{[A-Za-z_]\w*\}|[?!#$@*0-9-])/y;

/** `${x:-a.b}`, `${f%.md}`, `${n:0:9}`, `${list[@]}`: not `${x:=…}`, which gives a value, nor `${!x}`. */
const WIDE_EXPANSION = /\$\{#?(?:[A-Za-z_]\w*|\d)(?:\[(?:\d+|[@*])\])?(?::?[-+?%#/,^][\w./:*%#@,+ -]*|:[\d: -]+)?\}/y;

/** What a heredoc may be attached to. '' is a bare redirection (`> file <<EOF`). */
export const CONSUMERS = new Set(['cat', 'tee', '']);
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
export const EXPANDS = /[$`\\]/;
export const NOT_A_FILE = /^\/dev\/null$/;
/** Outside quotes, what the shell replaces by names it finds, by a list or by a home directory. */
const COMPLETED = /[*?[{~]/;

const JOINED = 'a line that a backslash joins to the next one';

const newCommand = () => ({ words: [], toFile: false, targets: [], given: [], read: [], heredocs: [] });

/**
 * One pass over the command: its simple commands (at every nesting level) and its heredocs.
 * `ok` is false, with `why`, as soon as something outside the grammar is met.
 *
 * For lib/stored-text.mjs a command also says what separates it from its neighbours (`before`,
 * `after`), its nesting `depth` and its `&&` `list`, and a word says where it is `quotedAt`,
 * which plain expansions it holds (`refs`) and whether the shell completes it (`glob`).
 * `given` are the texts of `<<<`, `read` the files after `<`. `inside` numbers the `$( … )` a command stands in, and `subs` of a word
 * holds the numbers of the ones it takes its text from.
 *
 * `wide`: also a `${…}` whose text holds no quote, `$`, brace or backslash, a bracket in a word, `[[`,
 * `<( … )`, `name() {` (a command whose words are the name and `()`) and `NAME=( … )` (a command marked `values`).
 * Only for lib/switchboard-reads.mjs, whose question is what a command names, not where a body ends.
 */
export function scan(cmd, { wide = false } = {}) {
  step(cmd.length);
  const commands = [];
  const heredocs = [];
  const stack = []; // "'", '"', or { kind: '$(' | '(', command, word, awaiting }
  let command = newCommand();
  let word = null; // { text, plain, quotedAt, refs, glob }
  let awaiting = null; // 'in' | 'out': the next word is a redirection operand
  let pending = []; // heredocs opened on this line: { heredoc, depth }
  let substitutions = 0; // how many `$( … )` the call holds
  let why = null;
  let before = ''; // the operator met last; a new line does not end a pipe or a list
  let list = 0;
  const fail = (reason) => { why = why ?? reason; };
  const joinsLines = (at) => cmd[at] === '\\' && cmd[at + 1] === '\n';

  const startWord = (plain) => {
    if (!word) word = { text: '', plain: true, quotedAt: Infinity, refs: [], subs: [], glob: false };
    if (!plain) { word.plain = false; word.quotedAt = Math.min(word.quotedAt, word.text.length); }
  };
  const endWord = () => {
    if (!word) return;
    if (awaiting === 'given') command.given.push(word);
    if (awaiting === 'in') command.read.push(word);
    if (awaiting === 'out' && !NOT_A_FILE.test(word.text)) { command.toFile = true; command.targets.push(word); }
    if (!awaiting) command.words.push(word);
    awaiting = null;
    word = null;
  };
  const endCommand = (after = '') => {
    endWord();
    step(stack.length); // the innermost `$( … )` is looked for
    awaiting = null;
    const empty = !(command.words.length || command.toFile || command.heredocs.length);
    if (!empty) commands.push(Object.assign(command, { before, after, list, depth: stack.length, inside: stack.findLast((f) => f.kind && f.kind !== '(')?.id ?? 0, values: stack[stack.length - 1]?.kind === 'list' }));
    if (!empty || after !== '\n') before = after;
    if (after !== '&&' && !(empty && after === '\n')) list += 1;
    command = newCommand();
  };
  // A file descriptor glued to an operator (`2>`, `3<<EOF`) is not a word of the command.
  const beforeOperator = () => { if (word && /^\d+$/.test(word.text) && word.plain) word = null; else endWord(); };
  const open = (kind) => {
    stack.push({ kind, command, word, awaiting, before, id: substitutions });
    command = newCommand(); word = null; awaiting = null;
    if (kind !== '(') before = '';
  };
  const close = () => {
    endCommand(')');
    const frame = stack.pop();
    ({ command, word, awaiting } = frame);
    if (frame.kind === '$(' || frame.kind === '<(') { startWord(false); word.text += '$()'; word.path = frame.kind === '<('; word.subs.push(frame.id); before = frame.before; }
    if (frame.kind === 'list') { word.subs.push(frame.id); before = frame.before; }
  };
  /**
   * A `$` outside single quotes, at `at`. Returns how many characters it consumed (0 after a
   * failure). `$(` opens a substitution. Every expansion bash reads as one word whatever it holds
   * is refused: a `<<` or a quote inside `${x:-…}`, `$[…]` or `$x[…]` is not what it looks like.
   */
  const expansion = (at, quoted) => {
    if (cmd[at + 1] === '(') {
      if (cmd[at + 2] === '(') { fail('arithmetic'); return 0; }
      startWord(false); substitutions += 1; open('$(');
      return 2;
    }
    SIMPLE_EXPANSION.lastIndex = at;
    WIDE_EXPANSION.lastIndex = at;
    const m = SIMPLE_EXPANSION.exec(cmd) ?? (wide ? WIDE_EXPANSION.exec(cmd) : null);
    if (m) {
      if (cmd[at + m[0].length] === '[') { fail('a subscript'); return 0; }
      startWord(false); word.refs.push({ at: word.text.length, raw: m[0] }); word.text += m[0];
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
      if (!heredoc.quoted && heredoc.body.includes('\\\n')) { fail(JOINED); break; }
    }
    pending = [];
    return at;
  };

  let i = 0;
  while (i < cmd.length && !why) {
    const ch = cmd[i];
    const top = stack[stack.length - 1];
    if (joinsLines(i)) fail(JOINED);
    else if (top === "'") {
      if (ch === "'") stack.pop(); else { if (ch === '\n' && pending.length) fail('a line that ends inside a quote while a heredoc body is pending'); word.text += ch; }
      i += 1;
    } else if (top === '"') {
      if (ch === '\\' && i + 1 < cmd.length) { word.text += cmd[i + 1]; i += 2; }
      else if (ch === '"') { stack.pop(); i += 1; }
      else if (ch === '`') fail('a backtick substitution');
      else if (ch === '$') i += expansion(i, true);
      else { if (ch === '\n' && pending.length) fail('a line that ends inside a quote while a heredoc body is pending'); word.text += ch; i += 1; }
    } else if (ch === '\\') {
      startWord(false); word.text += cmd[i + 1] ?? ''; i += 2;
    } else if (ch === "'" || ch === '"') {
      startWord(false); stack.push(ch); i += 1;
    } else if (ch === '`') {
      fail('a backtick substitution');
    } else if (ch === '$') {
      i += expansion(i, false);
    } else if (ch === '[' && word && !wide) {
      fail('a bracket inside a word');
    } else if (ch === '#' && !word) {
      fail('a comment');
    } else if (ch === '<') {
      if (cmd.startsWith('<<<', i)) { beforeOperator(); awaiting = 'given'; i += 3; }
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
      } else if (cmd[i + 1] === '(' && wide) { startWord(false); substitutions += 1; open('<('); i += 2; }
      else if (cmd[i + 1] === '(') fail('a process substitution');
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
        if (cmd[i] === '|' || cmd[i] === '!') { fail('a redirection written `>&|` or `>&!`'); break; }
        const dup = FD_DUPLICATE.exec(cmd.slice(i, i + 16));
        if (dup && dup[0].length < 16) { i += dup[0].length; awaiting = null; }
      }
    } else if (ch === '\n') {
      endCommand('\n');
      i = pending.length ? readBodies(i + 1) : i + 1;
    } else if (ch === ';') {
      if (cmd[i + 1] === ';' || cmd[i + 1] === '&') fail('a case terminator'); else { endCommand(';'); i += 1; }
    } else if (ch === '|') {
      endCommand(cmd[i + 1] === '|' ? '||' : '|'); i += cmd[i + 1] === '|' || cmd[i + 1] === '&' ? 2 : 1;
    } else if (ch === '&') {
      endCommand(cmd[i + 1] === '&' ? '&&' : '&'); i += cmd[i + 1] === '&' ? 2 : 1;
    } else if (ch === '(') {
      if (cmd[i + 1] === '(') fail('arithmetic');
      else if (wide && word?.plain && !command.words.length && !awaiting && FUNCTION.test(word.text) && /^\(\)[ \t\n]*\{[ \t\n]/.test(cmd.slice(i, i + OPERATOR_LOOKAHEAD))) {
        endWord(); startWord(true); word.text = '()'; endCommand('\n'); i += 2;
      } else if (wide && word?.plain && !awaiting && /^[A-Za-z_]\w*\+?=$/.test(word.text)) { substitutions += 1; open('list'); i += 1; }
      else if (word || command.words.length || awaiting) fail('a function definition or a parenthesis the gate does not parse');
      else { open('('); i += 1; }
    } else if (ch === ')') {
      if (top && typeof top === 'object') { close(); i += 1; } else fail('an unbalanced parenthesis');
    } else if (ch === ' ' || ch === '\t') {
      endWord(); i += 1;
    } else if (ODD_SPACE.test(ch)) {
      fail('a control character or a space that is not a space to bash');
    } else {
      startWord(true); word.glob ||= COMPLETED.test(ch); word.text += ch; i += 1;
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
export function nameOf(command) {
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
  return Boolean(Object.hasOwn(MESSAGE_TOOLS, n) && sub && sub.plain && MESSAGE_TOOLS[n].has(sub.text));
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

/**
 * Every command a bash call starts, substitutions included, as { words: [string], toFile }. Null when
 * the call is outside the grammar above, or a heredoc body is one the shell expands: the caller
 * must then take it that anything may run. A program's name that is not plain text is ''.
 */
export function startedCommands(command) {
  const { ok, commands, heredocs } = scan(String(command));
  if (!ok || heredocs.some((h) => !h.quoted && EXPANDS.test(h.body))) return null;
  return commands.map((c) => ({ words: c.words.map((w, i) => (i || nameOf(c) !== null ? w.text : '')), toFile: c.toFile }));
}

/** The text the command rules of guard-bash read: the command without its data heredoc bodies. */
export const commandRulesText = (command) => readHeredocs(command).text;
