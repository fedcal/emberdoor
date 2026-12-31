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
  text.split(/\r?\n/).forEach((line, i) => {
    const head = HEADING.exec(line);
    if (head) { release = { version: head[1], entries: [] }; out.push(release); entry = null; return; }
    if (/^#{1,6}\s/.test(line)) { entry = null; return; }
    if (!release) return;
    if (!line.trim()) { entry = null; return; }
    if (/^(?:[-*+]|\d+\.)\s/.test(line) || !entry) { entry = { line: i + 1, text: line }; release.entries.push(entry); }
    else entry.text += `\n${line}`;
  });
  return out;
}

/** Versions between two neighbours of the source that it does not have, by their numbering. */
function between(older, newer) {
  const [a, b] = [parts(older), parts(newer)];
  if (a[0] !== b[0]) return [];
  if (a[1] !== b[1]) return Array.from({ length: Math.max(0, b[1] - a[1] - 1) }, (_, i) => `${a[0]}.${a[1] + i + 1}.x`);
  return Array.from({ length: Math.min(1000, Math.max(0, b[2] - a[2] - 1)) }, (_, i) => `${a[0]}.${a[1]}.${a[2] + i + 1}`);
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
  for (const r of inside) if (!r.entries.length) gaps.push(`${r.version} has a heading and no entry`);
  return { releases: inside, gaps };
}
