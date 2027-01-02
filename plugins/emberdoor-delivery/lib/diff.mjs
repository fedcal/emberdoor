/**
 * What differs between commits, as git says it. Node standard library only.
 *
 *   changedInEach(git, pairs)   -> [[entry] | null]     for many pairs of trees { from, to } at once, names followed
 *   hunksOf(git, from, to)      -> [{ old, now }] | null   the hunks between two files, without context, each
 *                                  { start, count }; null when git gives none: they are not text
 *   hunksOfEach(git, pairs)     -> [the same]           for many pairs of files { from, to } at once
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

const RAW = ['-r', '-z', '--raw', '--no-abbrev', '--no-ext-diff', '--no-textconv'];

const OBJECT = /^[0-9a-f]{40,64}$/;

/** The entry that begins at `i`, and how many parts it takes. */
function entryAt(parts, i) {
  const [was, mode, id, now, status] = parts[i].slice(1).split(' ');
  const two = /^[RC]/.test(status);
  return { size: two ? 3 : 2, entry: { from: parts[i + 1], to: parts[i + (two ? 2 : 1)], before: { mode: was, id }, after: { mode, id: now } } };
}

/** Each line `<tree> <tree>` that git repeats, with the entries after it. Null unless it repeats all of them, in order. */
function changesIn(out, pairs) {
  const found = [];
  const parts = out.split('\0');
  for (let i = 0; i < parts.length;) {
    // Names stand only after an entry that begins with a colon, so a file called like two trees is none.
    for (let m; (m = /^([0-9a-f]+) ([0-9a-f]+)\n/.exec(parts[i])); parts[i] = parts[i].slice(m[0].length)) {
      const pair = pairs[found.length];
      if (pair?.from !== m[1] || pair.to !== m[2]) return null;
      found.push([]);
    }
    if (!parts[i]) { i += 1; continue; }
    const { size, entry } = entryAt(parts, i);
    found.at(-1).push(entry);
    i += size;
  }
  return found.length === pairs.length ? found : null;
}

export function changedInEach(git, pairs) {
  const r = git(['diff-tree', '--stdin', ...RAW, '-M'], { ...HERE, input: pairs.map(({ from, to }) => `${from} ${to}\n`).join('') });
  const found = r.ok ? changesIn(text(r), pairs) : null;
  // One that git cannot read must not take the answer from the others.
  return found ?? (pairs.length > 1 ? pairs.flatMap((pair) => changedInEach(git, [pair])) : [null]);
}

const PATCH = ['-U0', '--inter-hunk-context=0', '--no-color', '--no-ext-diff', '--no-textconv', '--no-indent-heuristic', '--diff-algorithm=myers'];

/** The hunks of a patch, file by file: Map(name -> hunks). The lines inside a hunk are counted, so none of them is taken for a heading. */
function hunksIn(patch) {
  const files = new Map();
  let hunks = [];
  let inside = 0;
  for (const line of patch.split('\n')) {
    if (inside > 0) { if (!line.startsWith('\\')) inside -= 1; continue; }
    const name = /^diff --git a\/(\S+) /.exec(line)?.[1];
    if (name) files.set(name, hunks = []);
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!m) continue;
    const [a, b, c, d] = [m[1], m[2] ?? 1, m[3], m[4] ?? 1].map(Number);
    hunks.push({ old: { start: a, count: b }, now: { start: c, count: d } });
    inside = b + d;
  }
  return files;
}

const isObject = (id) => OBJECT.test(id) && !/^0+$/.test(id);

export const hunksOf = (git, from, to) => hunksOfEach(git, [{ from, to }])[0];

/**
 * Files are compared by id, never by path: so git reads no file of the working tree. `git diff` takes two ids, and it can
 * start a filter all the same, so it does not run where the repository names one, as Git LFS does. `git diff-tree` starts
 * none, and takes trees. So two trees are made that hold the files, each pair under one name that no project has, and
 * these are compared. The trees are two small objects that nothing names: git
 * removes them when it tidies up. So a look that adds nothing to the record can still leave two objects in the clone,
 * and the same comparison makes the same two again. Attributes for every file, `*`, count as they do for a file without a path.
 */
export function hunksOfEach(git, pairs) {
  const asked = pairs.map(({ from, to }, i) => ({ from, to, name: String(i).padStart(from?.length ?? 0, '0') })).filter((x) => x.from !== x.to && [x.from, x.to].every(isObject));
  if (!asked.length) return pairs.map(({ from, to }) => (from === to ? [] : null));
  // One that git cannot read must not take the answer from the others.
  const alone = () => (pairs.length > 1 ? pairs.map((pair) => hunksOf(git, pair.from, pair.to)) : [null]);
  const trees = [(x) => x.from, (x) => x.to].map((idIn) => asked.map((x) => `100644 blob ${idIn(x)}\t${x.name}\n`).join(''));
  const made = git(['mktree', '--batch'], { ...HERE, input: trees.join('\n') });
  const ids = text(made).split('\n').filter(Boolean);
  if (!made.ok || ids.length !== 2) return alone();
  const r = git(['diff-tree', '-r', '-p', '--no-renames', ...PATCH, '--src-prefix=a/', '--dst-prefix=b/', ...ids], HERE);
  if (!r.ok) return alone();
  const files = hunksIn(text(r));
  const byName = new Map(asked.map((x) => [keyOf(x), files.get(x.name)]));
  return pairs.map((pair) => (pair.from === pair.to ? [] : byName.get(keyOf(pair))?.length ? byName.get(keyOf(pair)) : null));
}
const keyOf = ({ from, to }) => `${from} ${to}`;
