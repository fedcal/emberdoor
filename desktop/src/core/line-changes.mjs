/**
 * The difference between two texts, line by line, with a few lines around each change. A character that is not seen is
 * shown as a mark, so that a line never looks like another one; nothing is cut.
 *
 *   changesIn(before, after)   { added, removed, lines: [{ kind, text, line }] }
 *
 * `kind` is `same`, `added`, `removed`, or `skipped`, which has a `count` in place of the text. `line` is the number of
 * the line in the new text, or in the old one for a line that goes away.
 */
const AROUND = 3;
/** Above this many comparisons what is between the first and the last change is shown as removed and added. */
const MOST = 4_000_000;

const linesOf = (text) => (text === '' ? [] : text.replace(/\r?\n$/, '').split(/\r?\n/));
const seen = (text) => text.replace(/[^\P{C}\t]|[\p{Zl}\p{Zp}]/gu, '\uFFFD');

/** The longest run of lines that both have, as a table read from the end. */
function pairsOf(a, b) {
  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) {
    table[i * width + j] = a[i] === b[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  }
  return (i, j) => table[i * width + j];
}

function compare(a, b) {
  const steps = [];
  const common = a.length * b.length > MOST ? null : pairsOf(a, b);
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (common && i < a.length && j < b.length && a[i] === b[j]) { steps.push('same'); i += 1; j += 1; }
    else if (i < a.length && (j === b.length || !common || common(i + 1, j) >= common(i, j + 1))) { steps.push('removed'); i += 1; }
    else { steps.push('added'); j += 1; }
  }
  return steps;
}

/** Both texts from the start to the end, one step for each line. */
function stepsOf(a, b) {
  let start = 0;
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end += 1;
  return [...Array(start).fill('same'), ...compare(a.slice(start, a.length - end), b.slice(start, b.length - end)), ...Array(end).fill('same')];
}

export function changesIn(before, after) {
  const [a, b] = [linesOf(before), linesOf(after)];
  const steps = stepsOf(a, b);
  const near = new Set(steps.flatMap((kind, at) => (kind === 'same' ? [] : Array.from({ length: 2 * AROUND + 1 }, (_, i) => at - AROUND + i))));
  const lines = [];
  let [i, j] = [0, 0];
  steps.forEach((kind, at) => {
    if (near.has(at)) lines.push({ kind, text: seen(kind === 'removed' ? a[i] : b[j]), line: kind === 'removed' ? i + 1 : j + 1 });
    else if (lines.at(-1)?.kind === 'skipped') lines[lines.length - 1] = { kind: 'skipped', count: lines.at(-1).count + 1 };
    else lines.push({ kind: 'skipped', count: 1 });
    i += kind === 'added' ? 0 : 1;
    j += kind === 'removed' ? 0 : 1;
  });
  const count = (wanted) => steps.filter((kind) => kind === wanted).length;
  return { added: count('added'), removed: count('removed'), lines: near.size === 0 ? [] : lines };
}
