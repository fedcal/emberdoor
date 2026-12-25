/**
 * Every rule of the check, by name, with what it holds. The check goes on after a broken rule and gives the names of
 * all that are, so that a test can show a document that breaks one rule and no other. One is enough to refuse.
 */
export const RULES = Object.freeze({
  tiles: 'the pieces go from the first character to the last, with no gap and no overlap',
  form: 'a piece is made of the characters that its form allows',
  listed: 'what is left out is listed, with its place and its characters',
  contents: 'the table of contents has the headings, and nothing else',
  drawn: 'what is drawn is what the pieces say, in their order, in the same quotes and items',

  'first-place': 'the mark of the byte order is the first character',
  'line-start': 'a sign that begins a line has only such signs before it on its line',
  'block-apart': 'a block begins after what ends the one before it',
  'words-place': 'words are in a block, and none goes on after what stands between blocks',
  'sign-place': 'a sign that is among words is in a block that goes on',
  'words-joined': 'a comment, or the edge of a picture, does not join two words',
  'quote-depth': 'a block begins with as many signs as it has quotes',
  'only-a-paragraph': 'only a paragraph goes on in another line without a sign of its own; code has all its signs',
  'line-quotes': 'a line that goes on has no more signs than its block has quotes',
  'quote-in-code': 'a sign of a quote on a line of code is a word of the code',

  'number-written': 'a number of an item is written as it is drawn, or is listed',
  'counted-listed': 'the number that is not drawn is listed just before',
  'hash-level': 'the signs of a heading are followed by a heading of that level',
  'hashes-place': 'the signs that close a heading are on its line, after a space',
  'underline-level': 'a line under a heading gives its level, once',
  'underline-place': 'it is just under the words, in the same quotes',
  'heading-shown': 'a heading has its signs before it, or a line under it',
  'fence-code': 'a fence is followed by code',
  'fence-close': 'a fence is closed by the same sign, as many times or more, in the same quotes',
  'front-place': 'front matter begins the text',
  'language-place': 'a language follows a fence',
  'indent-kept': 'no line of code loses an indent that its fence does not have',
  'line-place': 'a line of code is in a block of code',
  'pad-width': 'what is left of a tab in code is one to three columns',
  'bar-cell': 'a bar at the start of a line is followed by a cell',
  'bar-place': 'a bar is in a line of cells, and there is a cell between two',
  'dashes-place': 'the dashes of a table are just under the names of its columns, in the same quotes',
  'row-place': 'a row that is not above the dashes is just under another row',

  'entity-known': 'an entity has a name of the table, or a number that is a character',
  'escape-sign': 'an escape stands before a sign',
  'mark-side': 'a mark touches the words that it marks',
  'mark-words': 'a mark is round some words',
  'mark-pair': 'each mark that opens closes, and the other way round',
  'tick-pair': 'code among words ends with as many ticks as it begins with',
  'link-pair': 'a link closes only after it opened',
  'link-end': 'a link or a picture ends as its beginning asks',
  'link-words': 'a link has words to see, or it would hide its address',
  'link-tail': 'an address follows the words of a link, once, in its brackets',
  'picture-pair': 'a picture closes, and only after it opened',
  'link-target': 'the characters that say where a link goes are in sight or listed',
  'link-goes': 'a link goes where these characters say, and is of the kind that they make',
  'link-differs': 'a link says that its words name another place when they do, and only then',
});

/** Whether the rule holds; a broken one is written down. */
export function must(state, rule, fine) {
  if (!fine) state.broken.add(rule);
  return fine;
}
