// Where a text names an edition of the catalogue. Pure: text and rows in, places out.

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const DASH = '\\-\\u2010\\u2011';

/**
 * "EX 1-B" must not be found inside "EX 1-B-4", nor "EX 1:2015" inside "EX 1:20151". A spelling that
 * ends with its year is complete, so only another digit makes it a different one. After any other
 * spelling a number or a single capital may be a further part. Words never hide it ("-certified"),
 * nor does a script that writes no spaces.
 */
export function patternOf(words) {
  const body = escaped(words.trim()).replace(/\s+/g, '[\\s\\u00a0]+').replace(/-/g, `[${DASH}]`);
  const longer = /(?<!\d)(?:19|20)\d{2}$/.test(words.trim())
    ? '\\p{N}'
    : `[\\p{Script=Latin}\\p{N}]|[.:${DASH}](?:\\p{N}|\\p{Lu}(?![\\p{L}\\p{N}]))`;
  return new RegExp(`(?<![\\p{Script=Latin}\\p{N}])${body}(?!${longer})`, 'gu');
}

/** The rows, each with its patterns, and for an old edition the patterns of the one that came after. */
export function searchable(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const patterns = (r) => (r?.citedAs ?? []).map(patternOf);
  return rows.filter((r) => r.citedAs?.length).map((r) => ({ row: r, patterns: patterns(r), next: patterns(byId.get(r.replacedBy)) }));
}

/* ------------------------------------------------- words of withdrawal */

/** So many characters are looked at on each side of a citation, on its line. A line can be as long as a file. */
const REACH = 240;
const WORDS = /(?<!\p{L})(?:withdr[ae]wn?|withdrawal|replac\p{L}*|supersed\p{L}*|obsolete\p{L}*|ritir\p{L}*|sostitu\p{L}*|obsolet\p{L}*)(?!\p{L})/iu;

/**
 * Does the line also speak of withdrawal or replacement, or name the edition that came after? This only
 * sorts what a person reads: whether the words mean this edition cannot be told, so they excuse nothing.
 */
function speaksOfIt(text, start, end, next) {
  const before = text.slice(Math.max(0, start - REACH), start).split('\n').at(-1);
  const after = text.slice(end, end + REACH).split('\n')[0];
  return [before, after].some((s) => WORDS.test(s) || next.some((p) => s.search(p) !== -1));
}

/* ---------------------------------------------------------------- places */

/** Offset -> line number, with the line starts worked out once and only when a text cites something. */
function lineFinder(text) {
  let starts = null;
  return (offset) => {
    if (!starts) {
      starts = [0];
      for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
    }
    let low = 0;
    let high = starts.length;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (starts[middle] <= offset) low = middle; else high = middle;
    }
    return low + 1;
  };
}

/** [{ row, line, text, withWords }] for one text, one for each entry and line. */
export function citationsIn(text, entries) {
  const lineOf = lineFinder(text);
  const found = [];
  for (const { row, patterns, next } of entries) {
    const lines = new Map();
    for (const pattern of patterns) {
      for (const m of text.matchAll(pattern)) {
        const line = lineOf(m.index);
        if (lines.has(line)) continue;
        lines.set(line, { row, line, text: m[0].replace(/\s+/g, ' '), withWords: speaksOfIt(text, m.index, m.index + m[0].length, next) });
      }
    }
    for (const c of lines.values()) found.push(c);
  }
  return found.sort((a, b) => a.line - b.line);
}
