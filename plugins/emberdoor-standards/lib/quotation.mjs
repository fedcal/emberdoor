/**
 * How much text of a standard a file may repeat (docs/adr/XXXX-limit-the-text-of-standards.md). A quotation is text between double quotation marks with
 * four words or more: shorter ones are names. Rules: at most 25 words, one per row, each followed by where it comes from,
 * for example (PCI DSS v4.0.1, 6.3.2), at most ten from one standard in one file, and none at all from ISO, IEC or CIS.
 * It counts words; it cannot know that a sentence without quotation marks was copied. Node standard library only.
 */
export const LIMITS = { words: 25, perRow: 1, perStandard: 10, shortest: 4 };

/** Publishers whose words are never repeated: identifiers and our own description only. */
const NEVER = /\b(?:iso|iec|cis)\b/;

const QUOTED = /"([^"]+)"|“([^”]+)”|«([^»]+)»|„([^“”]+)[“”]/g;
// The designation, its edition, then a clause or control identifier. The edition is asked for, not only the number.
const SOURCE = /^\s*\(\s*([^():]+?)\s*(?::\s*|\s+(?=v?\d+\.\d))([\w. ]+?)\s*,\s*([^()]+?)\s*\)/;

export const wordsOf = (text) => text.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** [{ text, words, standard, clause }] in one text; `standard` is null when nothing says where it comes from. */
export function quotationsIn(text) {
  return [...String(text).matchAll(QUOTED)].flatMap((m) => {
    const quoted = m[1] ?? m[2] ?? m[3] ?? m[4];
    const words = wordsOf(quoted);
    if (words < LIMITS.shortest) return [];
    const from = SOURCE.exec(String(text).slice(m.index + m[0].length));
    return [{ text: quoted, words, standard: from ? from[1].toLowerCase() : null, clause: from ? from[3] : null }];
  });
}

const textsOf = (value) => (typeof value === 'string' ? [value]
  : value && typeof value === 'object' ? Object.values(value).flatMap(textsOf) : []);

/** What breaks the limit in these parts. A part is a row, a control or a heading: { name, value }. */
export function overQuoted(parts, limits = LIMITS) {
  const perStandard = new Map();
  const found = parts.flatMap(({ name, value }) => {
    const all = textsOf(value).flatMap(quotationsIn);
    for (const q of all) if (q.standard) perStandard.set(q.standard, (perStandard.get(q.standard) ?? 0) + 1);
    return [
      ...all.filter((q) => q.words > limits.words).map((q) => `${name}: a quotation of ${q.words} words, and the limit is ${limits.words}`),
      ...all.filter((q) => !q.standard).map(() => `${name}: a quotation that does not say where it comes from, as in (PCI DSS v4.0.1, 6.3.2)`),
      ...all.filter((q) => q.standard && NEVER.test(q.standard)).map((q) => `${name}: a quotation from ${q.standard}, and the text of ISO, IEC and CIS is never repeated`),
      ...(all.length > limits.perRow ? [`${name}: ${all.length} quotations, and the limit is ${limits.perRow}`] : []),
    ];
  });
  const many = [...perStandard].filter(([, n]) => n > limits.perStandard)
    .map(([standard, n]) => `the file: ${n} quotations from ${standard}, and the limit is ${limits.perStandard}`);
  return [...found, ...many];
}
