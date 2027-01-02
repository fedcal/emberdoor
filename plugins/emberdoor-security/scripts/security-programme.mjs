#!/usr/bin/env node
/**
 * security-programme: has every open security risk and every serious finding, from every department, one place and one decision?
 *
 *   node security-programme.mjs [--root <dir>] [--wave <name>] [--json]
 *
 * Reads risk.v1, finding.v1 and review.v1 on the blackboard, and the register security-programme. It writes nothing. With --json and
 * nothing to correct, `plan` is the same programme as a plan.v1.
 * EXIT CODES: 0 all planned · 1 something has no place, no person or no end, also when a file was not read · 2 nothing found, and
 * something not measured: no artifact, no programme, a file that cannot be read. What was not read is always named. Without a programme it prints the order the numbers give, to begin from.
 */
import fs from 'node:fs';
import path from 'node:path';

import { checkScript, startCheck, wrongIn } from '../lib/check-run.mjs';
import { findingLine } from '../lib/cli.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { byExposure, judgeProgramme, keyOf, openItems, planOf } from '../lib/programme.mjs';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** [[file, artifact]] of one folder and its subfolders. What cannot be read is said: it may be the worst risk. */
function artifacts(dir, base, unmeasured) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { if (e.code !== 'ENOENT') unmeasured.push(`the blackboard cannot be read (${e.code})`); return []; }
  return entries.sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => {
    const full = path.join(dir, e.name);
    const rel = path.relative(base, full).split(path.sep).join('/');
    if (e.isSymbolicLink()) { unmeasured.push(`${rel} is a link, which is not followed`); return []; }
    if (e.isDirectory()) return artifacts(full, base, unmeasured);
    if (!/\.json$/i.test(e.name)) return [];
    try { return [JSON.parse(fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, ''))].flat().filter(isObject).map((a) => [rel, a]); } catch { unmeasured.push(`${rel} cannot be read as JSON`); return []; }
  });
}

const line = (i, row) => `${row ? `${row.rank}. ` : '-  '}${i.key}  ${i.title}  (${i.severity ?? `${Math.round(i.exposure)} EUR`})${row ? `  ${row.decision}, ${row.owner}${row.dueOn ? `, by ${row.dueOn}` : ''}${row.acceptedUntil ? `, accepted until ${row.acceptedUntil}` : ''}` : ''}`;

export const run = checkScript({
  usage: 'usage: security-programme.mjs [--root <dir>] [--wave <name>] [--json]', values: ['wave'],
  boundary: 'This orders what somebody wrote down. It does not say that every risk was found, and the figures are estimates of their authors.',
}, ({ args, root, kernel, read }) => {
  const unmeasured = [];
  const base = path.join(kernel.stateBase(root), 'blackboard');
  if (args.wave !== undefined && !/^[\w.-]+$/.test(args.wave)) return { unmeasured: [`${args.wave} is not the name of a wave`] };
  const all = artifacts(args.wave ? path.join(base, args.wave) : base, base, unmeasured);
  const { items, known, others, unmeasured: unclear } = openItems(all);
  unmeasured.push(...unclear);
  if (!known && !unmeasured.length) unmeasured.push(`the blackboard holds no security risk and no finding${others ? `, only ${others} items of other kinds` : ''}`);
  const programme = read('security-programme');
  const wrong = wrongIn({ 'security-programme': programme });
  const rows = new Map(programme.rows.filter((r) => r.state === 'open').map((r) => [keyOf(r.from, r.item), r]));
  const order = byExposure(items);
  const planned = order.filter((i) => rows.has(i.key)).sort((a, b) => rows.get(a.key).rank - rows.get(b.key).rank);
  const lines = [...planned.map((i) => line(i, rows.get(i.key))), ...order.filter((i) => !rows.has(i.key)).map((i) => line(i)),
    `${items.length} open items from ${new Set(items.map((i) => i.from)).size} authors${others ? `; ${others} risks of other kinds and smaller findings of other departments are not in this order` : ''}`];
  const judged = programme.unmeasured.length && !programme.rows.length ? [] : judgeProgramme(items, programme.rows);
  // A row about nothing may be about what could not be read.
  const unsure = (f) => f.rule === 'nothing-open' && unmeasured.length > 0;
  const findings = [...wrong.findings, ...judged.filter((f) => !unsure(f))];
  const missing = [...unmeasured, ...wrong.unmeasured, ...judged.filter(unsure).map(findingLine)];
  return { lines, findings, unmeasured: missing,
    extra: { ...(findings.length || missing.length ? {} : { plan: planOf(items, programme.rows) }), items: [...planned, ...order.filter((i) => !rows.has(i.key))].map((i) => ({ ...i, rank: rows.get(i.key)?.rank ?? null, decision: rows.get(i.key)?.decision ?? null })), otherItems: others } };
});

if (startedDirectly(import.meta.url)) process.exitCode = await startCheck(run);
