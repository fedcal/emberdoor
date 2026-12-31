/** What every converter shares: how a construct outside a table is said, and how running text is written. */
export class Outside extends Error {
  constructor(construct, line) { super(construct); this.construct = construct; this.line = line; }
}
export const outside = (construct, i) => { throw new Outside(construct, i + 1); };

/**
 * The number of a list item after `last` (null at the start of a list), or null for a bullet. reStructuredText reads
 * items whose numbers do not go up by one as a paragraph or as another list, and Markdown counts them anew.
 */
export function nextNumber(last, mark, i) {
  const number = /^\d/.test(mark) ? Number.parseInt(mark, 10) : null;
  if (last !== null && number !== null && number !== last + 1) outside('a list whose numbers do not go up by one', i);
  return number;
}

export const wordsIn = (text) => text.match(/[\p{L}\p{N}]+/gu) ?? [];

/** What Markdown would read as markup, in text that no construct took. */
const MARKDOWN_MARKS = /`|<(?![\s=\d])|\[|\]|\||\\|\*|~~|&#?\w+;|__|\{[A-Za-z][\w-]*\}|(?<=[\p{L}\p{N}])_(?![\p{L}\p{N}_])/u;

/**
 * One line of running text. `rules` are the inline rows of a construct table: each takes what its
 * pattern matches, and whatever is left over must mean nothing to Markdown.
 */
export function inline(text, i, rules, consumed = [], marks = MARKDOWN_MARKS) {
  const kept = [];
  let rest = text;
  for (const rule of rules) {
    rest = rest.replace(rule.inline, (...m) => {
      if (rule.drop) consumed.push({ line: i + 1, words: rule.drop });
      return `\u0000${kept.push(rule.write(...m)) - 1}\u0000`;
    });
  }
  const bad = marks.exec(rest);
  if (bad) outside(`the character \`${bad[0]}\` in running text`, i);
  // Once for each rule: what one took can lie inside what a later one took.
  for (let n = 0; n <= rules.length; n += 1) rest = rest.replace(/\u0000(\d+)\u0000/g, (_, k) => kept[Number(k)]);
  return rest;
}

export const fenced = (body, lang) => {
  const longest = Math.max(2, ...body.flatMap((l) => (l.match(/`+/g) ?? []).map((m) => m.length)));
  const fence = '`'.repeat(longest + 1);
  return [`${fence}${lang}`, ...body, fence];
};
