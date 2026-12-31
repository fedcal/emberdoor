/** A report and a map of the project. Every line is computed from the graph and starts with the path it is about. */
import { cohesion, folderOfGroup, groupEdges } from './group.mjs';
import { clean, withinBudget } from './query.mjs';

const TOP = 10;
/** A map without --budget has a bound all the same. */
export const MAP_BUDGET = 2000;
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** Counts the words of records that are no certain link; `report` names them. */
export const doubtful = (doubts) => { const n = doubts.filter((x) => x.rid).length; return n ? [`${n} path(s) that records name have no certain file or folder: shown as [possible], or not followed (report names them)`] : []; };
const LIMIT = 'note: groups follow declared packages and folders; a subsystem across folders is not one';
const top = (rows, all = rows.length) => [...rows.slice(0, TOP), ...(all > TOP ? [`… ${all - TOP} more`] : [])];

export function groupStats(graph, notes = []) {
  const { count } = groupEdges(graph);
  return [...graph.groups.map((g) => {
    const n = count.get(g.id);
    return clean(`${folderOfGroup(g)}  ${g.name}  ${g.nodes.length} files, ${n.inside} edges inside, ${n.across} across, cohesion ${cohesion(n)}`);
  }), LIMIT, ...notes];
}

const CODE = 'note: only imports and the entry points of a package lead from one group to another here; documents that name a file do not';
/** Groups by the imports over their border, most first, each followed by the groups it leads to. */
export function map(graph, notes, budget = MAP_BUDGET) {
  const { count, links } = groupEdges(graph, ['imports', 'exports']);
  const folder = new Map(graph.groups.map((g) => [g.id, folderOfGroup(g)]));
  const order = [...graph.groups].sort((a, b) => count.get(b.id).across - count.get(a.id).across || cmp(a.id, b.id));
  const rows = order.flatMap((g) => [
    clean(`${folder.get(g.id)}  ${g.name}  ${g.nodes.length} files`),
    ...links.filter((l) => l.from === g.id).map((l) => clean(`${l.first.evidence.path}:${l.first.evidence.line}  ${l.first.kind}  ${folder.get(l.to)}  (${l.edges} edge${l.edges > 1 ? 's' : ''})`)),
  ]);
  const foot = [CODE, LIMIT, ...notes];
  return { code: 0, lines: withinBudget([], rows, foot, budget), results: { groups: order.map((g) => ({ folder: folder.get(g.id), name: g.name, files: g.nodes.length })), links: links.map((l) => ({ from: folder.get(l.from), to: folder.get(l.to), edges: l.edges, evidence: l.first.evidence })) }, notes: foot };
}

/** One cycle for each set of files that all reach each other: the shortest through its first file. No recursion: a chain can be long. */
export function cycles(graph) {
  const out = new Map();
  const back = new Map();
  const put = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  for (const e of graph.edges) if (e.kind === 'imports' && e.to.startsWith('file:') && e.from !== e.to) { put(out, e.from, e.to); put(back, e.to, e.from); }
  const done = new Set();
  const finished = [];
  for (const start of [...out.keys()].sort(cmp)) {
    const stack = done.has(start) ? [] : [[start, 0]];
    done.add(start);
    while (stack.length) {
      const last = stack[stack.length - 1];
      const next = (out.get(last[0]) ?? [])[last[1]];
      last[1] += 1;
      if (next === undefined) { finished.push(last[0]); stack.pop(); } else if (!done.has(next)) { done.add(next); stack.push([next, 0]); }
    }
  }
  const set = new Map();
  for (const root of finished.reverse()) {
    if (set.has(root)) continue;
    set.set(root, root);
    for (const list = [root]; list.length;) for (const p of back.get(list.pop()) ?? []) if (!set.has(p) && done.has(p)) { set.set(p, root); list.push(p); }
  }
  const members = new Map();
  for (const [id, root] of set) put(members, root, id);
  return [...members.values()].filter((m) => m.length > 1).map((m) => {
    const inside = new Set(m);
    const first = m.sort(cmp)[0];
    const via = new Map([[first, null]]);
    const queue = [first];
    for (let i = 0; i < queue.length; i += 1) {
      for (const to of out.get(queue[i]) ?? []) {
        if (to === first) { const chain = [first]; for (let at = queue[i]; at !== null; at = via.get(at)) chain.unshift(at); return { chain, size: m.length }; }
        if (inside.has(to) && !via.has(to)) { via.set(to, queue[i]); queue.push(to); }
      }
    }
    return { chain: m, size: m.length };
  }).sort((a, b) => cmp(a.chain[0], b.chain[0]));
}

/** `gone` are the paths a record names that are not there, `doubts` its words that may be one of several; `counts` and `notes` are lines the caller has. */
export function report(graph, { gone, doubts, counts, notes, budget }) {
  const label = new Map(graph.nodes.map((n) => [n.id, n.path ?? n.name]));
  const by = new Map();
  for (const e of graph.edges) if (e.kind === 'imports' && e.to.startsWith('file:')) by.set(e.to, (by.get(e.to) ?? new Set()).add(e.from));
  const most = [...by].map(([id, from]) => [label.get(id), from.size]).sort((a, b) => b[1] - a[1] || cmp(a[0], b[0]));
  const loops = cycles(graph);
  const { count } = groupEdges(graph);
  const wide = [...graph.groups].filter((g) => count.get(g.id).across > 0).sort((a, b) => count.get(b.id).across - count.get(a.id).across || cmp(a.id, b.id));
  const sections = [
    ['Counts', counts],
    ['Imported by the most files', top(most.map(([p, n]) => `${p}  ${n} files import it`))],
    ['Import cycles', top(loops.map((c) => `${c.chain.map((id) => label.get(id)).join(' -> ')}${c.size + 1 > c.chain.length ? `  (one of the cycles among ${c.size} files)` : ''}`))],
    ['Groups with the most edges over their border', top(wide.map((g) => `${folderOfGroup(g)}  ${count.get(g.id).across} across, ${count.get(g.id).inside} inside`))],
    ['Records that name a path which is not in the tree', top(gone.map((x) => `${x.path}:${x.line}  ${x.rid}  ${x.target}`))],
    ['Words of records that are no certain path', top(doubts.filter((x) => x.rid).map((x) => `${x.path}:${x.line}  ${x.rid}  ${x.why}`))],
  ];
  const rows = sections.flatMap(([title, lines]) => [`## ${title}`, '', ...(lines.length ? lines.map(clean) : ['none found in what was read']), '']);
  return { code: 0, lines: withinBudget(['# Project graph report', ''], rows, [...notes, LIMIT], budget), results: { mostImported: most.slice(0, TOP).map(([file, n]) => ({ file, count: n })), cycles: loops.map((c) => c.chain.map((id) => label.get(id))), gone, doubts: doubts.filter((x) => x.rid).map(({ path, line, rid, why }) => ({ path, line, rid, why })) }, notes: [...notes, LIMIT] };
}
