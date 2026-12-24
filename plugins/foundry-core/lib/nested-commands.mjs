/**
 * The commands inside a command. The shell runs what stands in `$( … )`, backticks, `<( … )`, `>( … )`,
 * zsh's `=( … )` and `( … )` as commands of their own; the rules of guard-bash that read words in order
 * (the first `git`, the options after `rm`) need each one alone, and the one around it without them.
 *
 * nestedCommands() gives every inner command, innermost first, then the outer one, with `X` where an
 * inner one stood; `quoted` says that it stands inside "…", at any depth. Quotes are followed as the shell does: nothing runs inside '…'; `$(` and a backtick
 * run inside "…", a plain parenthesis does not. Every character lands in one result, so the whole is
 * linear. It never fails: where quotes are out of step (a comment with an apostrophe) an inner command
 * can be missed, so callers judge the command as typed as well. Node standard library only.
 */
export function nestedCommands(command) {
  const cmd = String(command);
  const found = [];
  const open = (kind, quoted) => ({ kind, quoted, quote: '', text: [] });
  const stack = [open('', false)];
  const close = () => {
    const { text, quoted } = stack.pop();
    found.push({ text: text.join(''), quoted });
    if (stack.length) stack[stack.length - 1].text.push('X');
  };
  for (let i = 0; i < cmd.length; i += 1) {
    const ch = cmd[i];
    const top = stack[stack.length - 1];
    if (top.quote === "'") {
      if (ch === "'") top.quote = '';
      top.text.push(ch);
    } else if (ch === '\\') {
      top.text.push(cmd.slice(i, i + 2));
      i += 1;
    } else if (ch === '`') {
      if (top.kind === '`') close(); else stack.push(open('`', top.quoted || top.quote === '"'));
    } else if (ch === '$' && cmd[i + 1] === '(') {
      stack.push(open('(', top.quoted || top.quote === '"'));
      i += 1;
    } else if (ch === '"') {
      top.quote = top.quote ? '' : '"';
      top.text.push(ch);
    } else if (!top.quote && ch === "'") {
      top.quote = "'";
      top.text.push(ch);
    } else if (!top.quote && ch === '(') {
      stack.push(open('(', top.quoted));
    } else if (!top.quote && ch === ')' && top.kind === '(') {
      close();
    } else top.text.push(ch);
  }
  while (stack.length) close();
  return found;
}
