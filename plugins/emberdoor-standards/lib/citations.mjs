// Where a text names an edition of the catalogue. Pure: text and rows in, places out.

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** "EX 1-B" must not be found inside "EX 1-B-4", nor "EX 1:2015" inside "EX 1:20151". */
export function patternOf(words) {
  const body = escaped(words.trim()).replace(/\s+/g, '[\\s\\u00a0]+').replace(/-/g, '[-\\u2010\\u2011]');
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}]|[-.:\\u2010\\u2011][\\p{L}\\p{N}])`, 'gu');
}

const SAYS_OLD = /\b(withdrawn|withdrew|ritirat[aeio])\b/iu;

/** The rows, each with its patterns, and for an old edition the patterns of the one that came after. */
export function searchable(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const patterns = (r) => (r?.citedAs ?? []).map(patternOf);
  return rows.filter((r) => r.citedAs?.length).map((r) => ({ row: r, patterns: patterns(r), next: patterns(byId.get(r.replacedBy)) }));
}

/**
 * [{ id, line, text, saysOld }] for one text. saysOld: the same line says that the edition was
 * withdrawn, or names the edition that came after it, so the writer knew.
 */
export function citationsIn(text, entries) {
  const found = new Map();
  for (const { row, patterns, next } of entries) {
    for (const pattern of patterns) {
      for (const m of text.matchAll(pattern)) {
        const start = text.lastIndexOf('\n', m.index) + 1;
        const end = text.indexOf('\n', m.index + m[0].length);
        const lines = text.slice(start, end === -1 ? undefined : end);
        const line = text.slice(0, m.index).split('\n').length;
        const saysOld = SAYS_OLD.test(lines) || next.some((p) => lines.search(p) !== -1);
        found.set(`${row.id}:${line}`, { id: row.id, line, text: m[0].replace(/\s+/g, ' '), saysOld });
      }
    }
  }
  return [...found.values()].sort((a, b) => a.line - b.line);
}
