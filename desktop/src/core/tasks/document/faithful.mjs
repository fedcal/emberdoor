/**
 * The check that the reader makes of itself at every reading: every letter and digit of the source is in the tree or
 * among what was left out, each as many times as it is written. It uses nothing of the parser, on purpose, so that it
 * does not share its mistakes: only the source, the tree as the page gets it, and what `left` holds.
 *
 * It counts characters, not places: what the tree holds more than once (an address beside the words of its link) can
 * cover a loss of the same characters elsewhere. It is a net under the parser, not a proof.
 */
const COUNTS = /[\p{L}\p{N}]/u;
const UNSEEN = /\p{Default_Ignorable_Code_Point}/u;

/** What is written only to say how to draw: it has letters, and no words. Anything more in a tag is not here. */
const SYNTAX = [
  /<!doctype html>/gi,
  /&(?:[a-z]{2,8}|#[0-9]{1,7}|#x[0-9a-f]{1,6});/gi,
  /<\/?(?:a|abbr|acronym|address|article|aside|b|bdi|bdo|big|blink|blockquote|body|br|caption|center|cite|code|col|colgroup|data|dd|del|details|dfn|dialog|dir|div|dl|dt|em|fieldset|figcaption|figure|font|footer|h[1-6]|head|header|hgroup|hr|html|i|img|ins|kbd|label|legend|li|main|map|mark|menu|meter|nav|ol|optgroup|option|output|p|picture|plaintext|pre|progress|q|rp|rt|ruby|s|samp|section|small|span|strike|strong|sub|summary|sup|table|tbody|td|tfoot|th|thead|time|tr|tt|u|ul|var|wbr|xmp)\s*\/?>/gi,
  /<(?:a\s+href|img\s+alt|ol\s+start)\s*=/gi,
];

/** Keys of the tree whose words are the reader's own, not those of the document. */
const OWN = new Set(['type', 'kind', 'mark', 'id', 'host', 'align']);

function add(counts, text, sign) {
  for (const character of text.toLowerCase()) {
    if (COUNTS.test(character) && !UNSEEN.test(character)) counts.set(character, (counts.get(character) ?? 0) + sign);
  }
}

/** Takes from the count every word that the tree shows: texts, addresses, numbers of lists and ticked boxes. */
function shown(counts, value) {
  if (typeof value === 'string') { add(counts, value, -1); return; }
  if (typeof value !== 'object' || value === null) return;
  if (value.type === 'list' && value.ordered) value.items.forEach((_, i) => add(counts, String(value.start + i), -1));
  if (value.checked === true) add(counts, 'x', -1);
  for (const [key, part] of Object.entries(value)) if (!OWN.has(key)) shown(counts, part);
}

export function shownWhole(source, blocks, left) {
  const counts = new Map();
  add(counts, SYNTAX.reduce((text, syntax) => text.replace(syntax, ' '), source), 1);
  shown(counts, blocks);
  // The words of `marks` are shown already: they only say where.
  for (const { kind, text } of left.omitted) if (kind !== 'marks') add(counts, text, -1);
  return [...counts.values()].every((missing) => missing <= 0);
}
