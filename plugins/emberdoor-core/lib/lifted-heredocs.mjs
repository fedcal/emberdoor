/**
 * The heredocs of a command, lifted out of it so that no reader of words takes a body for commands, and put back where a
 * command inside another one is read by itself (lib/shell-writes.mjs). Linear in the command's length. Node standard library only.
 */
import { step } from './judge-budget.mjs';
import { innerPlaces, nestedCommands } from './nested-commands.mjs';
import { tokenize } from './switchboard-write.mjs';

// A private-use character marks where a heredoc body was lifted out; it is removed from the
// command first, so a marker can only be one this module wrote.
export const MARK = '\uE000';
export const MARKED = new RegExp(`<<${MARK}\\d+`, 'g');
export const HEREDOC_WORD = new RegExp(`^<<${MARK}(\\d+)$`);
const HEREDOC_OPEN = /^<<(-?)[ \t]*((?:'[^'\n]*'|"[^"\n]*"|\\.|[^\s;&|<>()'"`\\])+)/;
// Where a heredoc stood and where its body ended, in a text that gets its heredocs back (innerCommands).
const KEPT = new RegExp(`<<${MARK}(\\d+)`, 'g');
const KEPT_END = '\uE001';
const KEPT_ENDS = new RegExp(`${KEPT_END}(\\d+)${KEPT_END}`, 'g');
// `$(( 1 << 2 ))`: a shift, and no heredoc.
const ARITHMETIC = /^\$?\(\((?:[^()\n]|\([^()\n]*\))*\)\)/;
const HEREDOC_LOOKAHEAD = 256;

/** The lines of one heredoc body starting at `from`, the index just past its terminator, and whether it has one. */
function readBody(cmd, from, { delim, strip }) {
  const lines = [];
  let i = from;
  let ended = false;
  while (i < cmd.length) {
    const nl = cmd.indexOf('\n', i);
    const end = nl === -1 ? cmd.length : nl;
    const line = strip ? cmd.slice(i, end).replace(/^\t+/, '') : cmd.slice(i, end);
    i = Math.min(end + 1, cmd.length);
    if (line === delim) { ended = true; break; }
    lines.push(line);
  }
  return { body: lines.join('\n'), next: i, ended };
}

/**
 * Step over one character that is inside quotes, or opens or closes a quote or a `$( … )`;
 * returns how many characters it consumed, or 0 when `ch` is ordinary command text. `stack`
 * holds the open contexts: `'` and `"` for quotes, `(` for a substitution or a group inside one, IN_BODY for a body that
 * the shell fills in, and a backtick for a command in it.
 */
const IN_BODY = 'body';
function stepQuoting(cmd, i, stack) {
  const ch = cmd[i];
  const top = stack[stack.length - 1];
  if (top === "'") { if (ch === "'") stack.pop(); return 1; }
  if (top === '"') {
    if (ch === '\\' && i + 1 < cmd.length) return 2;
    if (ch === '"') stack.pop();
    else if (ch === '$' && cmd[i + 1] === '(') { stack.push('('); return 2; }
    return 1;
  }
  if (ch === '\\' && i + 1 < cmd.length) return 2;
  if (ch === '`' && (top === IN_BODY || stack.includes('`'))) { if (top === IN_BODY) stack.push(ch); else while (stack.pop() !== ch); return 1; }
  if (top === IN_BODY) { if (ch === '$' && cmd[i + 1] === '(') { stack.push('('); return 2; } return 1; }
  if (ch === '"' || ch === "'") { stack.push(ch); return 1; }
  if (ch === '(' && stack.length) { stack.push('('); return 1; }
  if (ch === ')' && top === '(') { stack.pop(); return 1; }
  return 0;
}

/**
 * Lift every heredoc body out of `cmd` in one pass. The operator is replaced by a marker word
 * naming the body's index, so the tokenizer never reads body text as commands and each body can
 * be handed to the command it feeds. A heredoc inside `"$( … )"` is lifted too: that is how a
 * commit message or a pull-request body is usually passed (`git commit -m "$(cat <<'EOF' …)"`),
 * and its prose must not be read as redirections.
 *
 * `heredocs` says of each body how it was opened, whether the shell fills it in (no quote in the end word) and whether it
 * has an end. `at`: where it stood in the text that is left. `inBody`: `cmd` is such a body itself. `keep`: the text says where each body ended, for withHeredocs().
 */
export function liftHeredocs(cmd, { inBody = false, keep = false } = {}) {
  const chunks = [];
  let length = 0; // of the text so far
  const put = (chunk) => { chunks.push(chunk); length += chunk.length; };
  const heredocs = [];
  const stack = inBody ? [IN_BODY] : [];
  let pending = [];
  let i = 0;
  step(cmd.length);
  while (i < cmd.length) {
    const at = stack.at(-1);
    const counts = at !== "'" && (cmd.startsWith('$((', i) || (at !== '"' && at !== IN_BODY && cmd.startsWith('((', i)));
    const quoted = (counts && ARITHMETIC.exec(cmd.slice(i, i + HEREDOC_LOOKAHEAD))?.[0].length) || stepQuoting(cmd, i, stack);
    if (quoted) { put(cmd.slice(i, i + quoted)); i += quoted; continue; }
    const ch = cmd[i];
    if (ch === '<' && cmd[i + 1] === '<' && cmd[i + 2] !== '<' && cmd[i - 1] !== '<') {
      const m = HEREDOC_OPEN.exec(cmd.slice(i, i + HEREDOC_LOOKAHEAD));
      if (m) {
        put(` <<${MARK}${heredocs.length + pending.length} `);
        pending.push({ typed: m[0], delim: m[2].replace(/\\(.)|['"]/g, '$1'), strip: m[1] === '-', filled: !/['"\\]/.test(m[2]) });
        i += m[0].length;
        continue;
      }
    }
    if (ch === '\n' && pending.length) {
      i += 1;
      for (const p of pending) {
        const { body, next, ended } = readBody(cmd, i, p);
        heredocs.push({ ...p, body, ended });
        i = next;
      }
      put('\n');
      const first = heredocs.length - pending.length;
      pending.forEach((_, n) => { heredocs[first + n].at = length; });
      if (keep) pending.forEach((_, n) => put(`${KEPT_END}${first + n}${KEPT_END}`));
      pending = [];
      continue;
    }
    put(ch);
    i += 1;
  }
  return { text: chunks.join(''), heredocs };
}

/** A text with the heredocs that liftHeredocs() took out of it. */
const withHeredocs = (text, heredocs) => text.replace(KEPT, (_, n) => heredocs[n]?.typed ?? '').replace(KEPT_ENDS, (_, n) => `${heredocs[n].body}\n${heredocs[n].delim}\n`);

/**
 * The words of `cmd` where the commands inside "…" are a part of their word, whatever quotes they hold: so each part ends
 * where it ends. `hidden(i)`: the `part` as it was typed, with the bodies of the heredocs it opens behind it, and the
 * `commands` that run inside it, each with its own inner ones.
 */
export function partsOf(cmd, { pwsh = false } = {}) {
  const { text, heredocs } = liftHeredocs(cmd.replaceAll(MARK, ' ').replaceAll(KEPT_END, ' '));
  const again = ({ body, delim, ended }) => `${body}\n${ended ? `${delim}\n` : ''}`;
  const openedIn = (part) => [...part.matchAll(KEPT)].map(([, n]) => heredocs[n]).filter(Boolean);
  /** As it was typed, with the bodies that stand in it: those of a heredoc between quotes. */
  const typed = ([from, to]) => {
    const inside = openedIn(text.slice(from, to)).filter((h) => h.at <= to);
    return withHeredocs(inside.map((h, n) => text.slice(n ? inside[n - 1].at : from, h.at) + again(h)).join('') + text.slice(inside.at(-1)?.at ?? from, to), heredocs);
  };
  const inner = pwsh ? [] : innerPlaces(text); // whose quotes are those of bash
  let end = 0;
  const even = inner.map(([from, to]) => { const all = text.slice(end, from) + text.slice(from, to).replaceAll('"', '_'); end = to; return all; }).join('') + text.slice(end);
  const { segments, meta } = tokenize(even, { dqEscapes: !pwsh });
  let next = 0;
  const places = meta.map(({ at }) => {
    const first = next;
    while (next < inner.length && inner[next][0] < at[1]) next += 1;
    return inner.slice(first, next);
  });
  const hidden = (i) => {
    const { at } = meta[i];
    const bodies = openedIn(text.slice(...at)).filter((h) => h.at > at[1]);
    return { part: [typed(at), ...bodies.map(again)].join('\n'), commands: [...places[i].map(typed), ...bodies.filter((h) => h.filled && !pwsh).flatMap((h) => commandsInBody(h.body))] };
  };
  return { heredocs, segments, meta, hidden };
}
/** The commands that the shell runs when it fills in a body, each with its own inner ones. */
function commandsInBody(body) {
  const { text, heredocs } = liftHeredocs(body, { inBody: true, keep: true });
  return innerPlaces(text, { body: true }).map(([from, to]) => withHeredocs(text.slice(from, to), heredocs));
}

/** A shell takes the backslash from these signs when it fills in a body. */
export const filledBody = (body) => body.replace(/\\([\\$`\n])/g, (_, ch) => (ch === '\n' ? '' : ch));

/** The commands inside a text, each with its heredocs: all of a body, and of another text those in "…" that have one. */
export function innerCommands(cmd, { inBody = false } = {}) {
  if (!/[`(]/.test(cmd)) return [];
  const { text, heredocs } = liftHeredocs(cmd.replaceAll(MARK, ' ').replaceAll(KEPT_END, ' '), { inBody, keep: true });
  return nestedCommands(text, { body: inBody }).slice(0, -1).filter((n) => inBody || (n.quoted && n.text.includes(MARK))).map((n) => withHeredocs(n.text, heredocs));
}
