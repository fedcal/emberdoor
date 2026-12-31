/**
 * Glob matching without a regular expression built from the pattern: the patterns and the paths
 * both come from a checkout somebody else wrote, and a translated `**` can backtrack for minutes.
 * `*` and `?` stay inside one path segment, `**` spans any number of segments.
 */

/** One segment against one pattern segment, in O(length × pattern). */
function segment(pattern, text) {
  let p = 0; let t = 0; let star = -1; let mark = 0;
  while (t < text.length) {
    if (pattern[p] === '*') { star = p; mark = t; p += 1; }
    else if (p < pattern.length && (pattern[p] === '?' || pattern[p] === text[t])) { p += 1; t += 1; }
    else if (star !== -1) { p = star + 1; mark += 1; t = mark; }
    else return false;
  }
  while (pattern[p] === '*') p += 1;
  return p === pattern.length;
}

/** A pattern with no slash matches at any depth; a trailing slash means the folder and its content. */
export function globMatch(pattern, rel) {
  let pat = String(pattern);
  if (pat.startsWith('./')) pat = pat.slice(2);
  if (pat.endsWith('/')) pat += '**';
  const want = pat.includes('/') ? pat.split('/') : ['**', pat];
  const got = rel.split('/');
  const last = want.at(-1);
  if (!/[*?]/.test(last) && last !== got.at(-1)) return false;
  let row = new Array(got.length + 1).fill(false);
  row[0] = true;
  for (const w of want) {
    const next = new Array(got.length + 1).fill(false);
    if (w === '**') {
      let seen = false;
      for (let i = 0; i <= got.length; i += 1) { seen = seen || row[i]; next[i] = seen; }
    } else {
      for (let i = 1; i <= got.length; i += 1) next[i] = row[i - 1] && segment(w, got[i - 1]);
    }
    row = next;
  }
  return row[got.length];
}

export const matchesAny = (patterns, rel) => patterns.some((p) => globMatch(p, rel));
