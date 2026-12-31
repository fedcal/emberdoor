/**
 * Has a person approved a design for the work at hand? It reads the `design.v1` records of the blackboard and applies the
 * rule of `record-check.mjs --approved` (emberdoor-workflow): the approval holds the hash of the design as it is now, the
 * design is no draft, and an approval that names a branch counts on that branch only. test/disciplines.test.mjs compares
 * the two hashes. What the approval says is what its writer put: nothing here proves that a person gave it.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { paths } from './emberdoor.mjs';
import { readPlain } from './safe-write.mjs';
import { runGit } from './safe-git.mjs';

/** The newest records looked at: a blackboard grows for years and this runs before a write. */
const MAX_RECORDS = 500;
const normal = (text) => text.replace(/\r\n?/g, '\n').normalize('NFC');
function canonical(value) {
  if (typeof value === 'string') return JSON.stringify(normal(value));
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
}
export function designHash({ approval, producedBy, ...content }) {
  return `sha256:${createHash('sha256').update(canonical(content), 'utf8').digest('hex')}`;
}

/** The records of one schema on the blackboard of `root`, newest first: `{ file, doc }`. */
export function* blackboardRecords(root, schema) {
  const dir = paths(root).blackboard;
  const files = [];
  const names = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } };
  for (const wave of names(dir)) {
    if (!wave.isDirectory()) continue;
    for (const f of names(path.join(dir, wave.name))) {
      if (!f.isFile() || !f.name.endsWith('.json')) continue;
      const file = path.join(dir, wave.name, f.name);
      try { files.push({ file, at: fs.statSync(file).mtimeMs }); } catch { /* gone meanwhile */ }
    }
  }
  for (const { file } of files.sort((a, b) => b.at - a.at).slice(0, MAX_RECORDS)) {
    try {
      const text = readPlain(file);
      if (!text.includes(`"${schema}"`)) continue;
      const doc = JSON.parse(text);
      if (doc?.schema === schema) yield { file, doc };
    } catch { /* not a record */ }
  }
}

function branchOf(root) {
  try { return runGit(root, ['symbolic-ref', '--short', '-q', 'HEAD'], { timeoutMs: 1000 }).trim() || null; } catch { return null; }
}

/** The approved design that covers the work in `root`, or null. */
export function approvedDesign(root) {
  let branch;
  for (const { file, doc } of blackboardRecords(root, 'design.v1')) {
    if (doc.draft === true || !doc.approval || doc.approval.contentHash !== designHash(doc)) continue;
    if (!doc.approval.branch) return file;
    branch ??= branchOf(root) ?? '';
    if (doc.approval.branch === branch) return file;
  }
  return null;
}
