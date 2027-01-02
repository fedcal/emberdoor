#!/usr/bin/env node
/**
 * problem-check: has every cause that came back a problem record, and did each permanent fix hold?
 *
 *   node problem-check.mjs [--root <dir>] [--json]
 *
 * EXIT CODES: 0 nothing to correct · 1 a repeated cause with no record, a fix that did not hold, a late review, also when something
 * else was not read · 2 nothing found, and something not measured: no incident is recorded, or a file cannot be read.
 */
import { checkScript, startCheck, wrongIn } from '../lib/check-run.mjs';
import { startedDirectly } from '../lib/entry.mjs';

export const run = checkScript({
  usage: 'usage: problem-check.mjs [--root <dir>] [--json]',
  boundary: 'It compares the words somebody wrote as the cause. Two causes with different words, or an incident nobody recorded, do not show.',
}, ({ kernel, read, root }) => {
  const [incidents, problems] = [read('service-incidents'), read('problems')];
  // No problem record is an ordinary beginning. A file of them that cannot be read is not, and neither is no incident record.
  const begun = Boolean(kernel.rowsFile(root, 'problems').file);
  const { findings, unmeasured } = wrongIn({ 'service-incidents': incidents, ...(begun ? { problems } : {}) });
  if (!incidents.rows.length && !unmeasured.length) unmeasured.push('no incident is recorded');
  const key = (r) => `${r.service}\n${kernel.normal(String(r.cause)).toLowerCase()}`;
  const groups = Map.groupBy ? Map.groupBy(incidents.rows, key) : incidents.rows.reduce((m, r) => m.set(key(r), [...(m.get(key(r)) ?? []), r]), new Map());
  for (const [k, list] of groups) {
    const mine = problems.rows.filter((p) => key(p) === k);
    const ids = list.map((i) => i.id).join(', ');
    if (list.length > 1 && !mine.length && begun && problems.unread) { unmeasured.push(`${ids} have one cause, "${list[0].cause}": whether it has a problem record is not known`); continue; }
    if (list.length > 1 && !mine.length) { findings.push({ id: list[0].id, rule: 'repeated-without-record', message: `${ids} have one cause, "${list[0].cause}", and no problem record`, why: 'Each time it is repaired and never ended.' }); continue; }
    for (const p of mine) {
      const after = p.fixedAt ? list.filter((i) => kernel.instant(i.openedAt) > kernel.instant(p.fixedAt)) : [];
      if (after.length) findings.push({ id: p.id, rule: 'fix-did-not-hold', message: `${p.fixTask} was in service at ${p.fixedAt}, and ${after.map((i) => i.id).join(', ')} came after it with the same cause`, why: 'Open the problem again: the cause was another one, or only a part of it.' });
      const absent = list.filter((i) => !p.incidents.includes(i.id) && !after.includes(i));
      if (absent.length) findings.push({ id: p.id, rule: 'incident-not-linked', message: `${absent.map((i) => i.id).join(', ')} have this cause and are not in its list` });
    }
  }
  return { findings, unmeasured, lines: [`${incidents.rows.length} incidents, ${groups.size} causes, ${problems.rows.length} problem records`] };
});

if (startedDirectly(import.meta.url)) process.exitCode = await startCheck(run);
