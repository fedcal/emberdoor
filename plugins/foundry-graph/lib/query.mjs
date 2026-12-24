/**
 * Questions about a graph. Matching is code, every candidate is a node of the graph, and each answer
 * line carries the file and line it was read from. No synonym, no stemming, no guess.
 */

export const estimateTokens = (text) => (text ? Math.ceil(text.length / 4) : 0);

/** Graph strings come from a checkout: nothing printed may move the cursor or split a line. */
// eslint-disable-next-line no-control-regex
export const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ');

const words = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const label = (n) => n.path ?? n.name;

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
    (n) => n.name.toLowerCase() === low,
    (n) => want !== '' && words(n.name).join(' ') === want,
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

const describe = (n) => clean(n.kind === 'heading' ? `${n.path}:${n.line}  heading  ${n.name}` : `${label(n)}  ${n.kind}`);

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

/** `path:line  kind  name  [basis]`: where it was read, and the other end when that is another file. */
export const line = ({ edge, other }) => {
  const name = label(other) === edge.evidence.path ? '' : `  ${label(other)}`;
  return clean(`${edge.evidence.path}:${edge.evidence.line}  ${edge.kind}${name}  [${edge.basis}]${edge.typeOnly ? ' type-only' : ''}`);
};

/** Keeps the answer, footer included, inside `budget` estimated tokens and says what was left out. */
export function withinBudget(head, rows, foot, budget) {
  const all = [...head, ...rows, ...foot];
  if (!budget || estimateTokens(`${all.join('\n')}\n`) <= budget) return all;
  for (let kept = rows.length - 1; kept >= 0; kept -= 1) {
    const out = [...head, ...rows.slice(0, kept), ...foot, `… ${rows.length - kept} of ${rows.length} omitted (budget ${budget})`];
    if (kept === 0 || estimateTokens(`${out.join('\n')}\n`) <= budget) return out;
  }
  return [...head, ...foot, `… ${rows.length} of ${rows.length} omitted (budget ${budget})`];
}
