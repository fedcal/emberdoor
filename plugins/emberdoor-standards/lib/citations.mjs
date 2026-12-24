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

/* ---------------------------------------------------------- named as old */

/** So many characters are read on each side of a citation. More would cost time without end in a crafted file. */
const REACH = 240;
const NEXT = '\u0001';
/** A paragraph ends, or a sentence does. A short word before the point may be an abbreviation. */
const ENDS = /\n[^\S\n]*\n|(?<=\p{L}{4}[.!?]["')\]]*)\s/u;
const word = (list) => `(?<!\\p{L})(?:${list})(?!\\p{L})`;
/** Words that can turn the sentence round, in English and Italian. One of them is enough for a finding. */
const DOUBT = new RegExp(`[?]|\\p{L}n['\\u2019]t(?!\\p{L})|${word([
  'not|never|no|none|nobody|nothing|cannot|neither|nor|without|if|unless|until|till|whether|when|before|once|still|but|however|although|though|yet|despite|will|shall|should|would|plan\\p{L}*|propos\\p{L}*',
  'non|n\\u00e9|mai|nessun\\p{L}*|niente|nulla|senza|se|finch[\\u00e9e]|fino|quando|prima|ancora|ma|per\\u00f2|tuttavia|bench\\u00e9|sebbene|false|falso|sar\\u00e0|saranno|verr\\u00e0|verranno|dovr\\p{L}*',
].join('|'))}`, 'iu');

// Only signs on the same line, or a joining word, may stand between: the next line can be another entry of a list.
const LINK = '[^\\S\\n]*(?:[,:=|(\\[\\u2013\\u2014-][^\\S\\n]*)*';
const GAP = `(?:${LINK}(?:\\([^()]{0,60}\\)${LINK})?|\\s+)`;
// One gap, then words: a gap before each word would let a crafted line be split in endless ways.
const JOINING = `${GAP}(?:(?:which|that|it|is|was|has|been|now|since|already|che|\\u00e8|era|stat[ao]|ormai)\\s+)+`;
const AFTER = [
  new RegExp(`^(?:${LINK}(?:\\([^()]{0,60}\\)${LINK})?|${JOINING})(?:withdrawn|ritirat[ao])(?=\\s*(?:$|[.,;|)\\]])|\\s+(?:[(\\u2013\\u2014-]\\s?|${word('by|in|on|since|for|and|nel|il|da|dal|dalla|e|per')}))`, 'iu'),
  new RegExp(`^(?:${GAP}|${JOINING})(?:replaced by|superseded by|sostituit[ao] d[a-z]{1,4}['\\u2019]?)\\s*${NEXT}`, 'iu'),
  new RegExp(`^\\s*(?:\\u2192|[-=]>)\\s*${NEXT}`, 'u'),
];
const BEFORE = new RegExp(`${NEXT}${GAP}(?:(?:which|that|che|has|ha)\\s+)*(?:replace[sd]|supersede[sd]|sostituisce|sostituito)\\s+$`, 'iu');
const FROM = new RegExp(`${word('from|da|dal|dalla')}\\s+$`, 'iu');
const TO = new RegExp(`^\\s+(?:to|a|al|alla)\\s+${NEXT}`, 'iu');

/**
 * Does the sentence itself say that this edition is the old one? Only when "withdrawn" stands beside
 * the citation, or the edition that came after is joined to it (replaced by, from ... to ...), and no word
 * of the sentence can turn that round. Whatever this cannot tell is no, so it becomes a finding.
 */
function namedAsOld(text, start, end, next) {
  const from = Math.max(0, start - REACH);
  const to = Math.min(text.length, end + REACH);
  const head = text.slice(from, start).split(ENDS);
  const tail = text.slice(end, to).split(ENDS);
  if ((head.length === 1 && from > 0) || (tail.length === 1 && to < text.length)) return false; // no end in reach
  const plain = (s) => next.reduce((t, p) => t.replace(p, NEXT), s.replace(/[\u0001*_`~"\u201c\u201d\u00ab\u00bb]/g, ''));
  const before = plain(head.at(-1));
  const after = plain(tail[0]);
  if (DOUBT.test(before) || DOUBT.test(after)) return false;
  return AFTER.some((p) => p.test(after)) || BEFORE.test(before) || (FROM.test(before) && TO.test(after));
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

/**
 * [{ row, line, text, saysOld }] for one text, one for each entry and line. Where a line cites an
 * entry twice, the citation that does not say it is old counts.
 */
export function citationsIn(text, entries) {
  const lineOf = lineFinder(text);
  const found = [];
  for (const { row, patterns, next } of entries) {
    const lines = new Map();
    for (const pattern of patterns) {
      for (const m of text.matchAll(pattern)) {
        const line = lineOf(m.index);
        if (lines.get(line)?.saysOld === false) continue;
        lines.set(line, { row, line, text: m[0].replace(/\s+/g, ' '), saysOld: namedAsOld(text, m.index, m.index + m[0].length, next) });
      }
    }
    for (const c of lines.values()) found.push(c);
  }
  return found.sort((a, b) => a.line - b.line);
}
