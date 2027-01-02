/**
 * The commands inside a command. The shell runs what stands in `$( … )`, backticks, `<( … )`, `>( … )`,
 * zsh's `=( … )` and `( … )` as commands of their own; the rules of guard-bash that read words in order
 * (the first `git`, the options after `rm`) need each one alone, and the one around it without them.
 *
 * nestedCommands() gives every inner command, innermost first, then the outer one, with `${X}` where an
 * inner one stood; `quoted` says that it stands inside "…", at any depth, `around` that others stood in it. Quotes are followed as the shell does: nothing runs inside '…'; `$(` and a backtick
 * run inside "…", a plain parenthesis does not. Every character lands in one result, so the whole is
 * linear. In `$'…'` a backslash takes the next character in some shells and not in others: where it matters both readings
 * are given, the one of bash and zsh last. `body`: the text is the body of a heredoc that the shell fills in, where a quote is a
 * sign like another. It never fails. It knows no comments: lib/shell-comments.mjs gives it the text without them. Node standard library only.
 */
import { step } from './judge-budget.mjs';

export function nestedCommands(command, { body = false } = {}) {
  const cmd = String(command);
  const plain = read(cmd, false, body);
  if (!cmd.includes("$'") || !cmd.includes("\\'")) return plain;
  const last = read(cmd, true, body);
  const key = ({ text, quoted, around }) => `${quoted} ${around} ${text}`;
  const given = new Set(last.map(key));
  return [...plain.filter((n) => !given.has(key(n))), ...last];
}

/**
 * Where the commands stand that run inside "…", or in a `body`: `[from, to]` of each one that is in no other, with its own
 * inner ones and without the signs around it.
 */
export function innerPlaces(command, { body = false } = {}) {
  const places = [];
  read(String(command), true, body, (from, to) => places.push([from, to]));
  return places;
}

/** The shell takes these backslashes out of what stands in backticks before it runs it: the text is given as typed and as it is run. */
const IN_BACKTICKS = /\\([\\`$])/g;
const IN_BACKTICKS_QUOTED = /\\([\\`$"])/g;
/** The `quote` of a body: no sign closes it. */
const BODY = '<<';
/** What no sign stands in is taken in one piece: a piece for each character is memory to collect, and more so in a long text. */
const PLAIN = /[^\\`$"'()]+/y;
const QUOTED = /[^\\']+/y;
const runOf = (signs, cmd, from) => { signs.lastIndex = from; return signs.test(cmd) ? signs.lastIndex : from; };
/** One reading. `takes`: a backslash in `$'…'` takes the next character. */
function read(cmd, takes, body, tell = () => {}) {
  step(cmd.length);
  /** Where the last `$` stood that can open `$'`: not the second one of `$$`, and none behind a backslash. */
  let dollar = -2;
  const found = [];
  const open = (kind, quoted, from = 0) => ({ kind, quoted, from, quote: '', text: [], around: false });
  const stack = [{ ...open('', false), quote: body ? BODY : '' }];
  const close = (at) => {
    const { kind, text, quoted, around, from } = stack.pop();
    if (quoted && !stack.at(-1).quoted) tell(from, at);
    const typed = text.join('');
    found.push({ text: typed, quoted, around });
    const run = kind === '`' ? typed.replace(quoted ? IN_BACKTICKS_QUOTED : IN_BACKTICKS, '$1') : typed;
    if (run !== typed) found.push({ text: run, quoted, around });
    if (stack.length) { stack[stack.length - 1].text.push('${X}'); stack[stack.length - 1].around = true; }
  };
  for (let i = 0; i < cmd.length; i += 1) {
    const ch = cmd[i];
    const top = stack[stack.length - 1];
    const plain = runOf(top.quote === "'" || top.quote === "$'" ? QUOTED : PLAIN, cmd, i);
    if (plain > i) { top.text.push(cmd.slice(i, plain)); i = plain - 1; continue; }
    if (top.quote === "$'" && ch === '\\') {
      top.text.push(cmd.slice(i, i + 2));
      i += 1;
    } else if (top.quote === "'" || top.quote === "$'") {
      if (ch === "'") top.quote = '';
      top.text.push(ch);
    } else if (ch === '\\') {
      top.text.push(cmd.slice(i, i + 2));
      i += 1;
    } else if (ch === '`') {
      if (top.kind === '`') close(i); else stack.push(open('`', top.quoted || top.quote !== '', i + 1));
    } else if (ch === '$' && cmd[i + 1] === '(') {
      stack.push(open('(', top.quoted || top.quote !== '', i + 2));
      i += 1;
    } else if (ch === '"' && top.quote !== BODY) {
      top.quote = top.quote ? '' : '"';
      top.text.push(ch);
    } else if (!top.quote && ch === "'") {
      top.quote = takes && dollar === i - 1 ? "$'" : "'";
      top.text.push(ch);
    } else if (!top.quote && ch === '(') {
      stack.push(open('(', top.quoted));
    } else if (!top.quote && ch === ')' && top.kind === '(') {
      close(i);
    } else {
      if (ch === '$' && dollar !== i - 1) dollar = i;
      top.text.push(ch);
    }
  }
  while (stack.length) close(cmd.length);
  return found;
}
