/**
 * One graph over several folders, and `--watch`, which keeps it up to date while it runs. All on this machine: there
 * is no hosted form. Each root is built as it is alone, with its own settings; a link between two roots exists only
 * where one declares a package that the other's manifest is named after.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { build, cmp, serialise } from './build.mjs';
import { readSettings, CouldNotMeasure } from './scope.mjs';
import { readInside, safeWrite } from './safe-write.mjs';
import { stateBase, stateName, hasState } from './state-folders.mjs';

/** A folder name as part of a file name: lower case letters, digits, `-`. */
const slug = (text) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'folder';

const moved = (id, root) => id.replace(/^([a-z]+):root\//, `$1:${root}/`);

export function join(folders, base) {
  const taken = new Set();
  const parts = folders.map((dir) => {
    const name = slug(path.basename(dir)).slice(0, 50);
    let id = name;
    for (let i = 2; taken.has(id); i += 1) id = `${name}-${i}`;
    taken.add(id);
    let own = null;
    try { own = JSON.parse(readInside(dir, path.join(dir, 'package.json')) ?? 'null')?.name ?? null; } catch { /* no package */ }
    return { id, own, label: path.relative(base, dir).split(path.sep).join('/') || '.', graph: build(dir, readSettings(dir)).graph };
  });
  const all = (pick) => parts.flatMap((p) => pick(p.graph).map((x) => ({ ...x, root: p.id })));
  const names = new Map(parts.filter((p) => typeof p.own === 'string' && p.graph.nodes.some((n) => n.path === 'package.json')).map((p) => [p.own, p.id]));
  const edges = parts.flatMap(({ id, graph }) => {
    const label = new Map(graph.nodes.map((n) => [n.id, n.name]));
    return graph.edges.flatMap((e) => {
      const here = { ...e, from: moved(e.from, id), to: moved(e.to, id), evidence: { ...e.evidence, root: id } };
      const other = e.to.startsWith('package:root/npm/') && e.kind === 'depends-on' ? names.get(label.get(e.to)) : undefined;
      return other !== undefined && other !== id ? [here, { ...here, to: `file:${other}/package.json`, extractor: 'roots' }] : [here];
    });
  });
  const extractors = new Map();
  for (const p of parts) for (const x of p.graph.build.extractors) extractors.set(x.id, { ...x, files: (extractors.get(x.id)?.files ?? 0) + x.files });
  const skipped = new Map();
  for (const s of all((g) => g.build.skipped)) skipped.set(s.reason, (skipped.get(s.reason) ?? 0) + s.count);
  const sum = (key) => parts.reduce((n, p) => n + p.graph.build[key], 0);
  return {
    graph: {
      schema: 'graph.v1', producedBy: 'emberdoor-graph',
      roots: parts.map((p) => ({ id: p.id, label: p.label, digest: p.graph.build.digest })),
      build: {
        complete: parts.every((p) => p.graph.build.complete),
        digest: crypto.createHash('sha256').update(parts.map((p) => `${p.id}\0${p.graph.build.digest}\n`).join('')).digest('hex'),
        extractors: [...extractors.values(), { id: 'roots', version: '1', tier: 1, files: names.size, blind: 'a use of another root that no package manifest declares' }],
        skipped: [...skipped].map(([reason, count]) => ({ reason, count })),
        extractorErrors: sum('extractorErrors'), errors: all((g) => g.build.errors), unresolved: all((g) => g.build.unresolved), redacted: sum('redacted'),
      },
      nodes: parts.flatMap((p) => p.graph.nodes.map((n) => ({ ...n, id: moved(n.id, p.id) }))).sort((a, b) => cmp(a.id, b.id)),
      edges: edges.sort((a, b) => cmp(a.from, b.from) || cmp(a.kind, b.kind) || cmp(a.to, b.to) || cmp(a.evidence.path, b.evidence.path) || a.evidence.line - b.evidence.line || cmp(a.extractor, b.extractor)),
      groups: [],
    },
  };
}

export async function together(root, folders, { watch, every = '5' }, { out, seam }) {
  if (!hasState(root)) throw new CouldNotMeasure('this project has no state folder to keep the graph in; run `emberdoor init` first');
  if (!/^[1-9]\d{0,4}$/.test(every)) throw new CouldNotMeasure('--every is a number of seconds');
  const dirs = [...new Set(folders.map((f) => { const d = path.resolve(root, f); if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) throw new CouldNotMeasure(`${f} is not a folder`); return fs.realpathSync(d); }))];
  if (dirs.length < 2) throw new CouldNotMeasure('name two folders or more');
  const file = path.join(stateBase(root), 'scratch', 'graph-together.json');
  let last = null;
  for (let turn = 0; ; turn += 1) {
    const { graph } = join(dirs, root);
    if (graph.build.digest !== last) {
      safeWrite(root, file, serialise(graph));
      out(`${last === null ? 'wrote' : 'updated'} ${stateName(root)}/scratch/graph-together.json: ${graph.roots.map((r) => r.id).join(', ')}; ${graph.nodes.length} nodes, ${graph.edges.length} edges`);
      for (const e of graph.edges.filter((x) => x.extractor === 'roots')) out(`${e.evidence.root}/${e.evidence.path}:${e.evidence.line}  depends-on  ${e.to.slice(5)}  [${e.basis}]`);
      last = graph.build.digest;
    }
    if (!watch || turn + 1 === seam.turns) return 0;
    await (seam.wait ?? ((ms) => new Promise((done) => { setTimeout(done, ms); })))(Number(every) * 1000);
  }
}
