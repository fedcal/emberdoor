/**
 * Answers worth keeping, and what they teach. Neither is stored in the graph: both become candidates of the one
 * memory model, in the file the kernel lists with `emberdoor memory candidates`, and a candidate changes no fact
 * until the memory-curator takes it. Entries carry no session, so the rule that turns a repeated preference into a
 * fact never counts them.
 */
import fs from 'node:fs';
import path from 'node:path';
import { redact } from './redact.mjs';
import { clean } from './query.mjs';
import { currentGraph } from './current.mjs';
import { readInside, safeAppend } from './safe-write.mjs';
import { CouldNotMeasure } from './scope.mjs';
import { hasState, stateBase } from './state-folders.mjs';

/** As the kernel's own cap, past which it drops the oldest: an answer must not push a correction out. */
const MAX = 50;
const fileOf = (root) => path.join(stateBase(root), 'scratch', 'corrections', 'candidates.jsonl');
const read = (root) => (fs.existsSync(fileOf(root)) ? readInside(root, fileOf(root)) ?? '' : '').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });

function append(root, entries) {
  if (!hasState(root)) throw new CouldNotMeasure('this project has no memory; run `emberdoor init` first');
  if (read(root).length + entries.length > MAX) throw new CouldNotMeasure(`${MAX} candidates wait for a review, and nothing was added: review them first (emberdoor memory candidates)`);
  const at = new Date().toISOString();
  safeAppend(root, fileOf(root), entries.map((e) => `${JSON.stringify({ at, sessions: [], ...e })}\n`).join(''));
}

export function save(root, args, { question, answer, file, result = 'useful' }, { out }) {
  if (!question || !answer) throw new CouldNotMeasure('save needs --question and --answer');
  if (!['useful', 'dead-end'].includes(result)) throw new CouldNotMeasure('--result is useful or dead-end');
  const [q, a] = [question, answer].map((t) => redact(clean(t).replace(/\s+/g, ' ').trim()).text.slice(0, 1000));
  if (file !== undefined && !currentGraph(root).nodes.some((n) => n.kind === 'file' && n.path === file)) throw new CouldNotMeasure(`${file} is not a file of the graph`);
  append(root, [{ sentence: `Graph answer (${result}): ${q} -> ${a}${file ? ` [${file}]` : ''}`, source: 'emberdoor-graph', saved: { result, file: file ?? null } }]);
  out('saved as a memory candidate, not as a fact. See: emberdoor memory candidates');
  return 0;
}

/** A lesson counts the saved answers about one file. It is arithmetic: no model and no guess about why. */
export function lessons(root, args, options, { out }) {
  const all = read(root);
  const known = new Set(all.filter((c) => c.lesson).map((c) => c.sentence));
  const by = new Map();
  for (const c of all) if (c.source === 'emberdoor-graph' && typeof c.saved?.file === 'string') { const n = by.get(c.saved.file) ?? { useful: 0, 'dead-end': 0 }; if (Object.hasOwn(n, c.saved.result)) n[c.saved.result] += 1; by.set(c.saved.file, n); }
  const made = [...by].filter(([, n]) => n.useful + n['dead-end'] >= 2 && n.useful !== n['dead-end']).sort(([a], [b]) => (a < b ? -1 : 1)).map(([file, n]) => clean(n.useful > n['dead-end']
    ? `Graph lesson: ${file} answered ${n.useful} of ${n.useful + n['dead-end']} saved questions about it; open it first`
    : `Graph lesson: ${file} was a dead end in ${n['dead-end']} of ${n.useful + n['dead-end']} saved questions; do not start there`)).filter((s) => !known.has(s));
  if (!made.length) { out('no new lesson: it takes two saved answers that name the same file'); return 1; }
  append(root, made.map((sentence) => ({ sentence, source: 'emberdoor-graph', lesson: true })));
  made.forEach((s) => out(s));
  out(`${made.length} lesson(s) added as memory candidates, not as facts`);
  return 0;
}
