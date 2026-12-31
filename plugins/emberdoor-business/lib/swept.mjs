/**
 * Work with a promised day outside the blackboard: rows of this plugin's registers, and deliberations. One entry
 * says which field holds the day and when the row no longer waits for it.
 */
import fs from 'node:fs';
import path from 'node:path';

import { parseCsv } from './metric.mjs';

const filled = (v) => v !== undefined && v !== null && String(v).trim() !== '';
export const SWEPT = Object.freeze({
  objectives: { date: 'reviewOn', what: 'objective', by: 'owner', done: (r) => r.state === 'closed' },
  assumptions: { date: 'checkOn', what: 'statement', by: 'owner', done: (r) => filled(r.measuredOn) },
  processes: { date: 'reviewBy', what: 'process', by: 'owner', done: () => false },
  scenarios: { date: 'checkOn', what: 'indicator', by: 'source', done: (r) => filled(r.seen) },
  'market-entries': { date: 'reviewOn', what: 'market', by: 'decidedBy', done: () => false },
  portfolio: { date: 'reviewOn', what: 'project', by: 'decidedBy', done: () => false },
  'strategy-cases': { date: 'reviewOn', what: 'question', by: 'decisionOwner', done: (r) => filled(r.actualOutcome) || ['reviewed', 'set-aside'].includes(r.state) },
});

export const sweptFiles = (state) => Object.keys(SWEPT)
  .flatMap((id) => ['.json', '.csv'].map((ext) => ({ id, file: path.join(state, 'registers', id + ext) })))
  .filter((f) => fs.existsSync(f.file));

function rowsOf(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  if (file.endsWith('.json')) {
    const d = JSON.parse(text);
    if (!Array.isArray(d?.rows)) throw new Error('no list of rows');
    return d.rows;
  }
  const csv = parseCsv(text);
  if (csv.error) throw new Error(csv.error);
  return csv.rows.map((r) => Object.fromEntries(csv.header.map((h, i) => [h, r[i]])));
}

/** Items in the shape review-due uses. A file that cannot be read is a problem, never an empty list. */
export function sweptItems(state, problems) {
  const items = [];
  const add = (source, file, what, by, promised) => items.push({ source, file, what: String(what ?? ''), by: filled(by) ? String(by) : null, status: 'open', promised: String(promised) });
  const reading = (file, read) => { try { read(); } catch (e) { problems.push({ path: file, reason: `cannot be read (${e.message})` }); } };
  for (const { id, file } of sweptFiles(state)) {
    const s = SWEPT[id];
    reading(file, () => { for (const r of rowsOf(file)) if (r && filled(r[s.date]) && !s.done(r)) add('register', file, `${r.id}: ${r[s.what] ?? ''}`, r[s.by], r[s.date]); });
  }
  const dir = path.join(state, 'deliberations');
  for (const name of fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []) {
    const file = path.join(dir, name);
    reading(file, () => {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (filled(d?.decision?.reviewOn) && !filled(d.decision.actualOutcome)) add('deliberation', file, d.brief?.question, d.decision.by, d.decision.reviewOn);
    });
  }
  return items;
}
