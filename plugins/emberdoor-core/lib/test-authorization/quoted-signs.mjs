/**
 * Which signs of a command does the shell expand? The words of the kernel's reader have lost their quotes, so `'*'` and `*` look
 * the same in them. Here every such sign that stands between quotes is swapped for a private letter before the reader sees the
 * text, and put back after it: what is still a sign in a word is one the shell acts on.
 *
 *   markQuoted(text, { dqEscapes, pwsh })   the same text, with the quoted signs swapped, and `\'` outside quotes as a plain quote:
 *                                 in `bash -c 'n'\''m'\''ap …'` it is a quote for the shell inside. So is `\ ` a plain blank:
 *                                 `eval ls\ a` hands over two words
 *   markAll(text)                     the same for a text that is quoted as a whole
 *   unmark(word)                      the word as it was written
 *   expands(word, pwsh)               true when the shell may put something else, or several words, in its place
 *
 * Inside double quotes `$` and a backtick are still acted on, so they are never swapped there.
 */
/** What the kernel's reader writes in the place of a `$( … )`. */
export const SUBST = '\ufffe';

const SIGNS = '$`{*?[<';
const ESCAPED = '\'" \t';
const FIRST = 0xe100;
const QUOTED_GT = '\uffff';
const swap = (ch) => { const at = SIGNS.indexOf(ch); return at < 0 ? ch : String.fromCharCode(FIRST + at); };
const MARKED = new RegExp(`[\\u${FIRST.toString(16)}-\\u${(FIRST + SIGNS.length + ESCAPED.length - 1).toString(16)}${QUOTED_GT}]`, 'g');

/** What stays as it is, outside quotes and between them: taken in one piece. */
const OUTSIDE = /[^\\$'"]+/y;
const INSIDE = /[^\\$'"`{*?[<]+/y;

export function markQuoted(text, { dqEscapes = false, pwsh = false } = {}) {
  let out = '';
  let quote = null;
  for (let i = 0; i < text.length; i += 1) {
    const signs = quote === null ? OUTSIDE : INSIDE;
    signs.lastIndex = i;
    if (signs.test(text)) { out += text.slice(i, signs.lastIndex); i = signs.lastIndex; if (i === text.length) break; }
    const ch = text[i];
    if (quote === null) {
      // In PowerShell a backslash is a letter, and the quote behind it opens. Two of them say so to the reader.
      if (pwsh && ch === '\\' && /['"]/.test(text[i + 1] ?? '')) { out += '\\\\'; continue; }
      if (ch === '\\') {
        const at = pwsh || i + 1 >= text.length ? -1 : ESCAPED.indexOf(text[i + 1]);
        out += at < 0 ? ch + (text[i + 1] ?? '') : String.fromCharCode(FIRST + SIGNS.length + at);
        i += 1;
        continue;
      }
      if (ch === '$' && text[i + 1] === "'") {
        // The reader decodes this form itself, and what comes out of it stays a sign: it is refused, never guessed.
        let end = i + 2;
        while (end < text.length && text[end] !== "'") end += text[end] === '\\' ? 2 : 1;
        out += text.slice(i, end + 1);
        i = end;
        continue;
      }
      if (ch === "'" || ch === '"') quote = ch;
      out += ch;
    } else if (ch === quote) { quote = null; out += ch; } else if (quote === '"' && dqEscapes && ch === '\\') {
      const next = text[i + 1] ?? '';
      out += next === '$' || next === '`' ? swap(next) : ch + next;
      i += 1;
    } else out += quote === '"' && (ch === '$' || ch === '`') ? ch : swap(ch);
  }
  return out;
}

/** Every sign of a text swapped: a heredoc with a quoted end is handed over as it stands. */
export const markAll = (text) => [...text].map(swap).join('');

/** Nearly every word is of these signs alone: nothing in it was swapped, and nothing stands for something else. */
const BARE = /^[\w./:=@%+,-]*$/;

export const unmark = (word) => (BARE.test(word) ? String(word) : String(word).replace(MARKED, (ch) => (ch === QUOTED_GT ? '>' : (SIGNS + ESCAPED)[ch.charCodeAt(0) - FIRST])));

export const expands = (word, pwsh = false) => /[$`{*?[]/.test(word) || word.includes(SUBST) || (pwsh && word.startsWith('@'));
