/**
 * A call that waits, in words for a dialog that has only plain text. What the call contains was written by
 * a model, perhaps after reading a hostile file, so it can neither start a line of its own nor hide a part
 * of itself: line ends and letters that cannot be seen are shown as marks.
 */
const LONGEST = 1200;
const LONGEST_REASON = 200;
/** The texts that are written into a file. They can be long, and the window shows them. */
const FILE_TEXTS = { Write: ['content'], Edit: ['old_string', 'new_string'], NotebookEdit: ['new_source'] };

export const visible = (text) => String(text).replace(/\r?\n/g, ' \u23CE ').replace(/\t/g, ' ').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '\uFFFD');
const short = (text) => (text.length > LONGEST_REASON ? `${text.slice(0, LONGEST_REASON)}\u2026` : text);
const wordsOf = (value) => visible(typeof value === 'string' ? value : JSON.stringify(value));
const sizeOf = (fields) => fields.reduce((sum, { name, text }) => sum + name.length + text.length, 0);

/**
 * `whole` is false when what would run cannot be shown in full: then nobody can say yes to it here.
 * `counted` are the texts for a file that are given by their length only.
 */
export function describeCall({ tool, input, reason, path }) {
  const fields = Object.entries(input).map(([name, value]) => ({ name: visible(name), text: wordsOf(value) }));
  const texts = sizeOf(fields) > LONGEST && Object.hasOwn(FILE_TEXTS, tool) ? FILE_TEXTS[tool] : [];
  const shown = fields.filter(({ name }) => !texts.includes(name));
  const whole = sizeOf(shown) <= LONGEST;
  return Object.freeze({
    tool: short(visible(tool)),
    fields: whole ? shown : [],
    counted: fields.filter(({ name }) => texts.includes(name)).map(({ name }) => ({ name, length: String(input[name]).length })),
    whole,
    hidden: fields.some(({ name, text }) => `${name}${text}`.includes('\uFFFD')),
    reason: reason === null ? null : short(visible(reason)),
    path: path === null ? null : short(visible(path)),
  });
}
