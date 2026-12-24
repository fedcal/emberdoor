// The one place that escapes text for a Markdown table cell. Node standard library only.
//
// In a table row a backslash protects the character after it, so a pipe ends the cell unless an odd
// number of backslashes stands before it. Only the pipe is escaped: every other backslash is shown
// as written, and inside a code span a doubled backslash is shown as two (measured on the site's
// Markdown engine, satteri 0.10.5).

/** Inline Markdown with every pipe escaped. A pipe that is already escaped is left alone, so escaping twice is safe. */
export const escapePipes = (markdown) => String(markdown)
  .replace(/(\\*)\|/g, (whole, slashes) => (slashes.length % 2 === 1 ? whole : `${slashes}\\|`));

/** Inline Markdown as one table cell: pipes escaped, one line, trimmed. */
export const cell = (markdown) => escapePipes(markdown ?? '').replace(/\s*\n\s*/g, ' ').trim();

const PUNCTUATION = /[!-/:-@[-`{-~]/g;

/**
 * Literal text as inline code, in or out of a table (a table still needs `escapePipes`). A backtick
 * span in a table cannot show a backslash followed by a pipe, so that text becomes a `<code>`
 * element with its punctuation as character references.
 */
export function codeSpan(text) {
  const s = String(text);
  if (s.includes('\\|')) return `<code>${s.replace(PUNCTUATION, (c) => `&#${c.charCodeAt(0)};`)}</code>`;
  if (!s.includes('`')) return `\`${s}\``;
  const fence = '`'.repeat(1 + Math.max(...s.match(/`+/g).map((run) => run.length)));
  return `${fence} ${s} ${fence}`;
}

/** Literal text as inline code inside a table cell. */
export const codeCell = (text) => escapePipes(codeSpan(text));
