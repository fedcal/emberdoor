/** Version numbers as platforms write them, and the entries of a changelog (ROADMAP M139). Pure; no I/O. */

export const VERSION = /(?<![\w.])v?(\d{1,6}(?:\.\d{1,6}){1,3}(?:-[0-9A-Za-z.]{1,40})?)(?![\w])/;
const HEADING = /^#{1,4}\s+\[?v?(\d{1,6}(?:\.\d{1,6}){1,3}(?:-[0-9A-Za-z.]{1,40})?)(?![\w])/;
export const DATE = /(?<!\d)(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})(?!\d)/;

const parts = (v) => v.split('-')[0].split('.').map(Number);

/** Negative when `a` is older than `b`; a pre-release is older than its release. */
export function compare(a, b) {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return Number(!a.includes('-')) - Number(!b.includes('-'));
}

/**
 * `[{ version, entries: [{ line, text }] }]` in the order written. An entry is a top-level list item
 * with the lines that go on from it, or a paragraph; its text is the source's, byte for byte.
 */
export function releasesOf(text) {
  const out = [];
  let release = null;
  let entry = null;
  let fence = null;
  let blank = [];
  text.split(/\r?\n/).forEach((line, i) => {
    // A backtick fence has no backtick after it on its line: ```` ```word``` ```` is inline code.
    const mark = /^\s*(`{3,}(?=[^`]*$)|~{3,})/.exec(line)?.[1];
    // Inside a block every line belongs to the entry: a `#` there is neither a heading nor a release.
    const inside = fence !== null;
    if (mark) fence = !inside ? mark : mark.startsWith(fence) ? null : fence;
    if (!inside) {
      const head = HEADING.exec(line);
      if (head) { release = { version: head[1], entries: [] }; out.push(release); entry = null; blank = []; return; }
      if (/^#{1,6}\s/.test(line)) { entry = null; blank = []; return; }
    }
    if (!release) return;
    if (!line.trim()) { if (entry) blank.push(line); return; }
    // After a blank line an entry goes on only with an indented line, or inside its block.
    const goesOn = entry && (inside || (!/^(?:[-*+]|\d+\.)\s/.test(line) && (!blank.length || /^\s/.test(line))));
    if (goesOn) entry.text += `\n${[...blank, line].join('\n')}`;
    else { entry = { line: i + 1, text: line }; release.entries.push(entry); }
    blank = [];
  });
  return out;
}

/** Versions between two neighbours of the source that it does not have, by their numbering. */
function between(older, newer) {
  const [a, b] = [parts(older), parts(newer)];
  const upTo = (n) => Math.min(1000, Math.max(0, n));
  const patches = (from) => Array.from({ length: upTo((b[2] ?? 0) - from) }, (_, i) => `${b[0]}.${b[1]}.${from + i}`);
  if (a[0] !== b[0]) return [...Array.from({ length: upTo(b[1]) }, (_, i) => `${b[0]}.${i}.x`), ...patches(0)];
  if (a[1] !== b[1]) return [...Array.from({ length: upTo(b[1] - a[1] - 1) }, (_, i) => `${a[0]}.${a[1] + i + 1}.x`), ...patches(0)];
  return patches((a[2] ?? 0) + 1);
}
/**
 * The releases after `from` up to `to`, and what the source lacks of that interval: `{ releases, gaps }`.
 * `skipped` names versions the project says were never published.
 */
export function interval(releases, from, to, skipped = []) {
  const inside = releases.filter((r) => compare(r.version, from) > 0 && compare(r.version, to) <= 0).sort((a, b) => compare(a.version, b.version));
  const gaps = [];
  for (const end of [from, to]) if (!releases.some((r) => compare(r.version, end) === 0)) gaps.push(`${end} is not in the source${end === from ? ', which may be cut short' : ''}`);
  const chain = [from, ...inside.map((r) => r.version).filter((v) => !v.includes('-'))];
  for (let i = 1; i < chain.length; i += 1) for (const missing of between(chain[i - 1], chain[i])) if (!skipped.includes(missing)) gaps.push(`${missing} is missing between ${chain[i - 1]} and ${chain[i]}`);
  for (const [i, r] of inside.entries()) if (i && compare(r.version, inside[i - 1].version) === 0) gaps.push(`${r.version} is written twice`);
  for (const r of inside) if (!r.entries.length) gaps.push(`${r.version} has a heading and no entry`);
  return { releases: inside, gaps };
}
