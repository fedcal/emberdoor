/**
 * Questions about a graph. Matching is code, every candidate is a node of the graph, and each answer
 * line carries the file and line it was read from. No synonym, no stemming, no guess.
 */
import { RECORD_KINDS, titleOf } from './records.mjs';

export const estimateTokens = (text) => (text ? Math.ceil(text.length / 4) : 0);

/** Graph strings come from a checkout: nothing printed may move the cursor or split a line. */
// eslint-disable-next-line no-control-regex
export const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ');

/** Words of any script. A script written without spaces is cut by the segmenter of Node, which needs no package. */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const segmenter = new Intl.Segmenter('und', { granularity: 'word' });
const words = (s) => s.normalize('NFKC').replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean)
  .flatMap((w) => (NO_SPACES.test(w) ? [...segmenter.segment(w)].filter((x) => x.isWordLike).map((x) => x.segment) : [w]));
const label = (n) => n.path ?? n.name;
const isRecord = (n) => RECORD_KINDS.includes(n.kind);
/** What stands for a node in a drawing or a list of nodes: a record is not its document, and its name says if it still holds. */
export const titled = (n) => (isRecord(n) ? n.name : label(n));

/**
 * Exact path, then path suffix, then case-folded name, then the words of the name. The first rule
 * that matches anything wins.
 */
export function match(graph, text, { kinds = null } = {}) {
  const pool = graph.nodes.filter((n) => !kinds || kinds.includes(n.kind));
  const low = text.toLowerCase();
  const want = words(text).join(' ');
  const rules = [
    (n) => label(n) === text,
    (n) => n.path !== undefined && n.path.endsWith(`/${text}`) && n.kind !== 'heading',
    (n) => titleOf(n).toLowerCase() === low || (isRecord(n) && n.name.toLowerCase().startsWith(`${low} `) && !/\s/.test(low)),
    (n) => want !== '' && words(titleOf(n)).join(' ') === want,
    // Where no space parts the words, a query for one of them must find the name that holds it.
    (n) => NO_SPACES.test(want) && ` ${words(titleOf(n)).join(' ')} `.includes(` ${want} `),
  ];
  for (const rule of rules) {
    const hits = pool.filter(rule);
    if (hits.length) return hits;
  }
  return [];
}

const bigrams = (s) => new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2)));

/** The nearest names that exist in the graph, by shared character pairs. */
export function suggest(graph, text, { kinds = null, limit = 5 } = {}) {
  const want = bigrams(text.toLowerCase().slice(0, 200));
  return graph.nodes
    .filter((n) => !kinds || kinds.includes(n.kind))
    .map((n) => {
      const got = bigrams(n.name.toLowerCase());
      let shared = 0;
      for (const b of got) if (want.has(b)) shared += 1;
      return { n, score: shared / (want.size + got.size || 1) };
    })
    .filter((x) => x.score > 0.1)
    .sort((a, b) => b.score - a.score || (a.n.id < b.n.id ? -1 : 1))
    .slice(0, limit)
    .map((x) => x.n);
}

const describe = (n) => clean(n.kind === 'heading' || isRecord(n) ? `${n.path}:${n.line}  ${n.kind}  ${n.name}` : `${label(n)}  ${n.kind}`);

export const candidates = (nodes, limit = 20) => [
  ...nodes.slice(0, limit).map((n) => `  ${describe(n)}`),
  ...(nodes.length > limit ? [`  … ${nodes.length - limit} more`] : []),
];

/** Edges into (`in`) or out of (`out`) a node, as records with the other end resolved. */
export function links(graph, node, direction, kinds) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const [near, far] = direction === 'in' ? ['to', 'from'] : ['from', 'to'];
  return graph.edges
    .filter((e) => e[near] === node.id && (!kinds || kinds.includes(e.kind)) && e.basis !== 'inferred')
    .map((e) => ({ edge: e, other: byId.get(e[far]) }))
    .filter((x) => x.other)
    .sort((a, b) => (a.edge.evidence.path < b.edge.evidence.path ? -1 : a.edge.evidence.path > b.edge.evidence.path ? 1 : a.edge.evidence.line - b.edge.evidence.line));
}

/** Beside the basis, never instead of it: ` confidence 0.7 (assigned by a model)`. Nothing for an edge with no number. */
export const sureness = (edge) => (edge.confidence ? ` confidence ${Number(edge.confidence.value.toFixed(2))} (assigned by ${edge.confidence.assignedBy === 'model' ? 'a model' : `the ${edge.confidence.assignedBy}`})` : '');

/** `path:line  kind  name  [basis]`: where it was read, and the other end when that is another file. */
export const line = ({ edge, other }) => {
  const name = edge.kind === 'constrains' ? `  ${other.name}` : label(other) === edge.evidence.path ? '' : `  ${label(other)}`;
  return clean(`${edge.evidence.path}:${edge.evidence.line}  ${edge.kind}${name}  [${edge.basis}${edge.through ? `, through ${edge.through}/` : ''}]${edge.typeOnly ? ' type-only' : ''}${sureness(edge)}`);
};

/**
 * Keeps the answer, notes included, inside `budget` estimated tokens and says what was left out. When the
 * notes alone do not fit, they are counted and left out too. `keep` is printed last and never left out, nor is `head`
 * then: an answer that found nothing must not lose its warning.
 */
export function withinBudget(head, rows, foot, budget, keep = []) {
  const all = [...head, ...rows, ...foot, ...keep];
  const cost = (lines) => estimateTokens(`${lines.join('\n')}\n`);
  if (!budget || cost(all) <= budget) return all;
  const cut = (kept, notes) => [...head, ...rows.slice(0, kept), ...notes, `… ${rows.length - kept} of ${rows.length} omitted (budget ${budget})`, ...keep];
  let low = 0;
  let high = rows.length - 1;
  while (low < high) { const mid = Math.ceil((low + high) / 2); if (cost(cut(mid, foot)) <= budget) low = mid; else high = mid - 1; }
  if (rows.length && cost(cut(low, foot)) <= budget) return cut(low, foot);
  const least = [...(keep.length ? head : []), `… all ${rows.length} result(s) and ${foot.length} note(s) omitted (budget ${budget})`, ...keep];
  return keep.length || cost(least) <= budget ? least : [`… all omitted (budget ${budget})`];
}
