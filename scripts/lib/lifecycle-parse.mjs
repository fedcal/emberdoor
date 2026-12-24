/**
 * Small readers for vendor pages, used by scripts/lib/lifecycle-sources.mjs. Node standard library only.
 * Everything here throws ShapeError when the text is not what it was: a source that changed must stop
 * the refresh and name itself, never produce a shorter table.
 */

export class ShapeError extends Error {}
export const shape = (condition, message) => { if (!condition) throw new ShapeError(message); };

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', dagger: '†' };

/** Markup to one line of plain text. Tags become spaces, so words in neighbouring elements never merge. */
export function plain(html) {
  return html
    .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^<>]*>/g, ' ')
    .replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|([a-z]{2,8}));/gi, (m, dec, hex, name) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? m;
      const cp = parseInt(dec ?? hex, dec ? 10 : 16);
      return cp > 31 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : ' ';
    })
    .replace(/[\s\u200b\ufeff]+/g, ' ')
    .trim();
}

/** Every table row as an array of plain cell texts. Accepts markup with the closing tags left out. */
export function rowsOf(html) {
  return html
    .split(/<tr\b[^>]*>/i)
    .slice(1)
    .map((row) => row.split(/<\/tr>|<\/table>/i)[0].split(/<t[hd]\b[^>]*>/i).slice(1).map(plain));
}

export function json(body, what) {
  try { return JSON.parse(body); } catch { throw new ShapeError(`${what} is not JSON any more`); }
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const two = (n) => String(n).padStart(2, '0');

/** "Oct. 21, 2025", "30 Sep 2027", "Sep 2033" or an ISO date; a month stays a month. */
export function vendorDate(s, what) {
  const t = String(s).trim();
  if (/^\d{4}-\d{2}(-\d{2})?$/.test(t)) return t;
  const m = /^(?:(\d{1,2}) )?([A-Za-z]{3,9})\.? (?:(\d{1,2}),? )?(\d{4})$/.exec(t);
  const month = m ? MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1 : 0;
  shape(month > 0 && !(m[1] && m[3]), `${what}: "${t.slice(0, 60)}" is not a date it can read`);
  const day = m[1] ?? m[3];
  return `${m[4]}-${two(month)}${day ? `-${two(day)}` : ''}`;
}

/** The first match, or a ShapeError that says which statement is gone. */
export function must(text, re, what) {
  const m = re.exec(text);
  shape(m, `the statement about ${what} is no longer there`);
  return m;
}
