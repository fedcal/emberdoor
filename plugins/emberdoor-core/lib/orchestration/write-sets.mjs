/**
 * The files a subagent is told it may write, and whether two such sets meet (ROADMAP M101, D68).
 *
 * A dispatch prompt declares its write set on a line of its own, or as the list under it:
 *
 *   Writes: src/api/**, docs/api.md
 *
 *   Writes:
 *   - src/api/**
 *   - docs/api.md
 *
 * `Writes: none` declares that nothing is written. A folder stands for everything in it, `*` and `?`
 * for part of one name, `**` for any number of folders. Two sets that MAY meet are said to meet: a
 * wrong "no" loses work, a wrong "yes" costs one sentence in a prompt.
 *
 * It is a declaration, not a fence: nothing here stops an agent from writing elsewhere.
 */
import path from 'node:path';

const HEAD = /^\s*(?:[-*]\s+)?(?:\*\*)?(?:writes|write set)(?:\*\*)?\s*:(?:\*\*)?\s*(.*)$/i;
const ITEM = /^\s*[-*]\s+(.+)$/;
const MAX_PATHS = 200;
const MAX_SEGMENTS = 40;

const bare = (text) => text.trim().replace(/^[`'"]+|[`'".;]+$/g, '').trim();

/** The declared paths, `[]` for `none`, or null when the prompt declares nothing. */
export function declaredWrites(prompt) {
  const lines = String(prompt ?? '').split(/\r?\n/);
  const at = lines.findIndex((l) => HEAD.test(l));
  if (at === -1) return null;
  const inline = bare(HEAD.exec(lines[at])[1]);
  if (/^none$/i.test(inline)) return [];
  if (inline) return inline.split(',').map(bare).filter(Boolean).slice(0, MAX_PATHS);
  const below = lines.slice(at + 1);
  const end = below.findIndex((l) => !ITEM.test(l));
  const items = (end === -1 ? below : below.slice(0, end)).map((l) => bare(ITEM.exec(l)[1])).filter(Boolean);
  return items.length ? items.slice(0, MAX_PATHS) : null;
}

const wild = (s) => /[*?]/.test(s);

/**
 * `file` as the segments two sets are compared by: relative to the checkout it is in, `.` and `..`
 * resolved, letter case and Unicode form folded, because two names that differ only there are one
 * file on macOS and Windows.
 */
export function segmentsOf(file, roots = []) {
  const plain = String(file).replace(/\\/g, '/');
  const root = roots.map((r) => r.replace(/\\/g, '/').replace(/\/+$/, '')).find((r) => plain === r || plain.startsWith(`${r}/`));
  const rel = root === undefined ? plain : plain.slice(root.length + 1);
  const clean = path.posix.normalize(rel || '.').normalize('NFC').toLowerCase();
  const segments = clean.split('/').filter((s) => s && s !== '.').slice(0, MAX_SEGMENTS);
  return /\/$/.test(plain) ? [...segments, '**'] : segments;
}

/** A last name with an extension is a file: nothing is in it. Write `v1.d/` for a folder with a dot. */
const isFile = (s) => s !== undefined && !wild(s) && /[^.]\.[a-z][a-z0-9]{0,9}$/.test(s);

const patternOf = (s) => new RegExp(`^${s.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*').replace(/\?/g, '.')}$`, 'u');

/** Can one name match both segments? With a wildcard on both sides only what comes before it is compared. */
function sameName(a, b) {
  if (!wild(a) && !wild(b)) return a === b;
  if (!wild(a)) return patternOf(b).test(a);
  if (!wild(b)) return patternOf(a).test(b);
  const [x, y] = [a, b].map((s) => s.slice(0, s.search(/[*?]/)));
  return x.startsWith(y) || y.startsWith(x);
}

/** May the two paths name a common file? The end of either one is a folder that holds the rest. */
export function pathsMeet(a, b) {
  const seen = new Map();
  const nothingLeft = (list, from) => list.slice(from).every((s) => s === '**');
  const meet = (i, j) => {
    if (i === a.length) return nothingLeft(b, j) || !isFile(a.at(-1));
    if (j === b.length) return nothingLeft(a, i) || !isFile(b.at(-1));
    const key = i * (MAX_SEGMENTS + 2) + j;
    if (seen.has(key)) return seen.get(key);
    seen.set(key, false);
    const found = a[i] === '**' ? meet(i + 1, j) || meet(i, j + 1)
      : b[j] === '**' ? meet(i, j + 1) || meet(i + 1, j)
        : sameName(a[i], b[j]) && meet(i + 1, j + 1);
    seen.set(key, found);
    return found;
  };
  return meet(0, 0);
}

/** The pairs `[mine, theirs]` of two write sets that may name the same file, as they were written. */
export function overlaps(mine, theirs, roots = []) {
  const other = theirs.map((f) => [f, segmentsOf(f, roots)]);
  return mine.flatMap((f) => {
    const own = segmentsOf(f, roots);
    return other.filter(([, s]) => pathsMeet(own, s)).map(([g]) => [f, g]);
  });
}

/** Pairs of tasks of a plan.v2 that may run at the same time and write the same files. */
export function planOverlaps(plan) {
  const tasks = Array.isArray(plan?.tasks) ? plan.tasks : [];
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const before = (t, seen = new Set()) => {
    for (const id of t?.dependsOn ?? []) if (!seen.has(id)) { seen.add(id); before(byId.get(id), seen); }
    return seen;
  };
  const chains = new Map(tasks.map((t) => [t.id, before(t)]));
  const writes = (t) => ['create', 'modify', 'test'].flatMap((k) => t.files?.[k] ?? []);
  return tasks.flatMap((a, i) => tasks.slice(i + 1)
    .filter((b) => !chains.get(a.id).has(b.id) && !chains.get(b.id).has(a.id))
    .map((b) => ({ a: a.id, b: b.id, pairs: overlaps(writes(a), writes(b)) }))
    .filter((x) => x.pairs.length));
}
