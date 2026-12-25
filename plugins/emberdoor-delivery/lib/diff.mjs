/**
 * What differs between commits, as git says it. Node standard library only.
 *
 *   changed(git, from, to, renames) -> [entry] | null      one difference; `renames` is '--no-renames' or '-M'
 *   changedInEach(git, pairs)       -> [[entry]] | null    the same, names followed, for many pairs { from, to } at once
 *   hunksOf(git, from, to)          -> [{ old, now }] | null   the hunks between two files, without context, each
 *                                      { start, count }; null when git gives none: they are not text
 *
 * An entry is { from, to, before, after }: the names in both trees, and { mode, id } in both. Names are bytes as
 * text and back without loss, because neither a file nor its name has to be UTF-8; `nameOf` is the one to show.
 */
/** No local replacement of a commit is believed. */
export const HERE = { env: { GIT_NO_REPLACE_OBJECTS: '1' } };
export const NOTHING = Object.freeze({ mode: '000000', id: null });
export const isThere = ({ mode }) => mode !== NOTHING.mode;
export const text = (r) => r.out.toString('latin1');
export const nameOf = (bytes) => Buffer.from(bytes, 'latin1').toString('utf8');

const RAW = ['-r', '-z', '--raw', '--no-abbrev', '--no-ext-diff'];

const OBJECT = /^[0-9a-f]{40,64}$/;

/** The entry that begins at `i`, and how many parts it takes. */
function entryAt(parts, i) {
  const [was, mode, id, now, status] = parts[i].slice(1).split(' ');
  const two = /^[RC]/.test(status);
  return { size: two ? 3 : 2, entry: { from: parts[i + 1], to: parts[i + (two ? 2 : 1)], before: { mode: was, id }, after: { mode, id: now } } };
}

export function changed(git, from, to, renames) {
  const r = git(['diff-tree', ...RAW, renames, from, to], HERE);
  if (!r.ok) return null;
  const parts = text(r).split('\0').filter(Boolean);
  const found = [];
  for (let i = 0; i < parts.length;) {
    const { size, entry } = entryAt(parts, i);
    found.push(entry);
    i += size;
  }
  return found;
}

export function changedInEach(git, pairs) {
  // With a second commit on the line, git compares with that one as if it were the only parent.
  const r = git(['diff-tree', '--stdin', ...RAW, '-M'], { ...HERE, input: pairs.map(({ from, to }) => `${to} ${from}\n`).join('') });
  if (!r.ok) return null;
  const parts = text(r).split('\0').filter(Boolean);
  const found = new Map(pairs.map(({ to }) => [to, []]));
  let commit = null;
  for (let i = 0; i < parts.length;) {
    // Names stand only after an entry that begins with a colon, so a file called like a commit is no commit.
    if (!parts[i].startsWith(':')) { commit = parts[i].trim(); i += 1; continue; }
    const { size, entry } = entryAt(parts, i);
    found.get(commit)?.push(entry);
    i += size;
  }
  return pairs.map(({ to }) => found.get(to));
}

export function hunksOf(git, from, to) {
  if (from === to) return [];
  // Two objects by id, never a path: so git reads no file of the working tree and runs no filter.
  if (![from, to].every((id) => OBJECT.test(id))) return null;
  const r = git(['diff', '-U0', '--inter-hunk-context=0', '--no-color', '--no-ext-diff', '--no-textconv', '--no-indent-heuristic', '--diff-algorithm=myers', from, to], HERE);
  if (!r.ok) return null;
  const hunks = [];
  let inside = 0;
  for (const line of text(r).split('\n')) {
    const m = inside > 0 ? null : /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (m) {
      const [a, b, c, d] = [m[1], m[2] ?? 1, m[3], m[4] ?? 1].map(Number);
      hunks.push({ old: { start: a, count: b }, now: { start: c, count: d } });
      inside = b + d;
    } else if (inside > 0 && !line.startsWith('\\')) inside -= 1;
  }
  return hunks.length ? hunks : null;
}
