// The rows of a register of this plugin, each with what the shared engine finds wrong in it. A row with a problem is
// kept beside its problems, so a check can say why it does not count.
import fs from 'node:fs';
import { NotMeasured } from './export.mjs';

/** [{ row, problems }], or null when the project keeps no such register. `others` is { id: rows } of what it points at. */
export function recorded(id, { root, on, engine, others = {} }) {
  const description = JSON.parse(fs.readFileSync(new URL(`../registers/${id}.json`, import.meta.url), 'utf8'));
  const place = engine.rowsFile(root, id);
  if (place.missing) return null;
  const read = place.error ? place : engine.readRows(place.file, description);
  if (read.error) throw new NotMeasured(`the register ${id} cannot be used: ${read.error}`);
  const { agents, agentProblems = [] } = engine.loadDescriptions({ root, enabled: null });
  const { findings, unmeasured } = engine.checkRows(description, read.rows, { root, on, agents, others, lines: read.lines, emptyBecause: read.emptyBecause });
  const whole = findings.filter((f) => f.row === null).map((f) => f.message);
  const unread = [...agentProblems.map((p) => `the names of the agents: ${p.message}`), ...unmeasured, ...whole];
  if (unread.length) throw new NotMeasured(`the register ${id} cannot be judged: ${unread.join('; ')}`);
  return read.rows.map((row, i) => ({ row, problems: findings.filter((f) => f.row === i + 1).map((f) => `${f.field ?? ''} ${f.message}`.trim()) }));
}
