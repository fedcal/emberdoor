/**
 * How much text of a standard a file may repeat (docs/adr/XXXX-limit-the-text-of-standards.md). A quotation is text between
 * quotation marks that is followed by a standard, or any text between double ones with four words or more: shorter ones
 * without a source are names. Rules: at most 25 words, one per row, each followed by where it comes from, for example
 * (OWASP ASVS v5.0.0, 13.3.1), at most ten from one standard in one file, and only from publishers whose licence was read
 * and allows it. It cannot know that a sentence without quotation marks was copied. Node standard library only.
 */
export const LIMITS = { words: 25, perRow: 1, perStandard: 10, shortest: 4 };

/** The publishers whose licence was read and allows a quotation with its source. Every other one: identifiers and our own words. */
const ALLOWED = /^(?:nist|w3c|wcag|owasp|slsa|(?:regulation|directive) (?:eu|ec))\b/i;
/** Does this name begin with one of them? WCAG names an ISO number too, and its text is free. */
export const mayBeQuoted = (standard) => ALLOWED.test(standard);
const ALLOWED_NAMES = 'NIST, W3C, OWASP, SLSA and EU law';
/** What stands in brackets after a few words when they come from a sold standard, also without its edition. */
const SOLD = /^\s*\([^()]*\b(?:ISO|IEC|CIS|PCI|AICPA|COBIT|ITIL|BS EN|UNI|CEI|DIN|EN \d{4,})\b[^()]*\)/;

const QUOTED = /"([^"]+)"|“([^”]+)”|«([^»]+)»|„([^“”]+)[“”]/g;
const SINGLE = /(?<![\p{L}\p{N}])'([^'\n]+)'|‘([^’\n]+)’/gu;
// The designation, its edition, then a clause or control identifier. The edition is asked for, not only the number.
const SOURCE = /^\s*\(\s*([^():]+?)\s*(?::\s*|\s+(?=v?\d+\.\d))([\w. ]+?)\s*,\s*([^()]+?)\s*\)/;

export const wordsOf = (text) => text.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** [{ text, words, standard, clause, sold }] in one text; `standard` is null when nothing says where it comes from. */
export function quotationsIn(value) {
  const text = String(value);
  const read = (m, single) => {
    const quoted = m.slice(1).find((x) => x !== undefined);
    const words = wordsOf(quoted);
    const rest = text.slice(m.index + m[0].length);
    const from = SOURCE.exec(rest);
    const sold = SOLD.test(rest);
    if (!from && !sold && (single || words < LIMITS.shortest)) return [];
    return [{ text: quoted, words, standard: from ? from[1].toLowerCase() : null, clause: from ? from[3] : null, sold }];
  };
  return [...[...text.matchAll(QUOTED)].flatMap((m) => read(m, false)), ...[...text.matchAll(SINGLE)].flatMap((m) => read(m, true))];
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
      ...all.filter((q) => !q.standard).map(() => `${name}: a quotation that does not say where it comes from, as in (OWASP ASVS v5.0.0, 13.3.1)`),
      ...all.filter((q) => q.sold || (q.standard && !mayBeQuoted(q.standard))).map((q) => `${name}: a quotation from ${q.standard ?? 'a standard that is sold'}, and the text only of ${ALLOWED_NAMES} may be repeated`),
      ...(all.length > limits.perRow ? [`${name}: ${all.length} quotations, and the limit is ${limits.perRow}`] : []),
    ];
  });
  const many = [...perStandard].filter(([, n]) => n > limits.perStandard)
    .map(([standard, n]) => `the file: ${n} quotations from ${standard}, and the limit is ${limits.perStandard}`);
  return [...found, ...many];
}
