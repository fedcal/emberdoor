#!/usr/bin/env node
/**
 * programme-record — write what one command of a plan answered, as a row of the register `programme-checks`.
 *
 *   node programme-record.mjs --plan <plan.json> --wave <id> --command <text> --exit <code> --by <who> --export-on <YYYY-MM-DD>
 *   node programme-record.mjs --plan <plan.json> --wave <id> --reported complete|in-progress|not-started|not-mentioned
 *   both: [--on <YYYY-MM-DD>] [--root <dir>] [--json]
 *
 * The first form is for the moment after a command ran, before the report is read, so it takes no --reported. The second fills in
 * what the report says for every row of that wave. A command that already has a row gets the new answer, the old one is printed,
 * and the report must be compared again. It runs no command, and it writes no other file.
 *
 * EXIT CODES: 0 written · 2 nothing was written, and why: no valid plan.v1, a wave or a command the plan does not have, a value
 * that is not one, or a register that is a CSV or cannot be read. Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { safeWrite } from '../hooks/safe-write.mjs';
import { args, createCheck } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel } from '../lib/kernel.mjs';
import { commandsOf, readPlan } from '../lib/plans.mjs';

const ID = 'programme-checks';
const LIMIT = 'It writes what it is told a command answered: it did not run it.';

/** The row for a command that ran, without `reported`: the report has not been read for this answer. */
const ranRow = (o, plan, on) => ({ plan, milestone: o.wave, command: o.command.trim(), exitCode: Number(o.exit), ranOn: on, exportOn: o['export-on'], checkedBy: o.by });

/** What is missing or too much for either form, or null. */
function shape(o) {
  if (!o.plan || !o.wave) return 'name the plan and the wave with --plan and --wave';
  const run = ['command', 'exit', 'by', 'export-on'];
  if (o.reported !== undefined) return run.some((k) => o[k] !== undefined) ? '--reported is written in a second step, after the report is read' : null;
  const absent = run.filter((k) => !o[k]?.trim());
  if (absent.length) return `missing ${absent.map((k) => `--${k}`).join(', ')}`;
  return /^\d{1,10}$/.test(o.exit) ? null : `--exit is not an exit code: ${o.exit}`;
}

/** The new rows and what to say about them, or { error }. */
function change(rows, o, plan, on) {
  const same = (r) => path.posix.normalize(String(r.plan)) === plan && r.milestone === o.wave;
  if (o.reported !== undefined) {
    const hit = rows.filter(same).length;
    return hit ? { rows: rows.map((r) => (same(r) ? { ...r, reported: o.reported } : r)), said: `${hit} row(s) of ${o.wave}: the report says ${o.reported}` } : { error: `${o.wave} has no row yet: write first what its commands answered` };
  }
  const row = ranRow(o, plan, on);
  const at = rows.findIndex((r) => same(r) && String(r.command).trim() === row.command);
  if (at >= 0) return { rows: rows.map((r, i) => (i === at ? { id: r.id, ...row } : r)), said: `${o.wave}, "${row.command}": ${row.exitCode}, was ${rows[at].exitCode}` };
  const taken = new Set(rows.map((r) => r.id));
  let n = rows.length + 1;
  while (taken.has(`h${n}`)) n += 1;
  return { rows: [...rows, { id: `h${n}`, ...row }], said: `${o.wave}, "${row.command}": ${row.exitCode}` };
}

async function main(argv) {
  const o = args(argv, { values: ['plan', 'wave', 'command', 'exit', 'by', 'export-on', 'reported', 'on', 'root'], flags: ['json'] });
  const check = createCheck();
  const refuse = (why) => { check.unmeasured(`nothing was written: ${why}`); return check.finish({ limit: LIMIT, json: o.json }); };
  const wrong = o.error ?? shape(o);
  if (wrong) return refuse(wrong);
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) return refuse(kernel.error);

  const file = path.posix.normalize(o.plan);
  const { plan, error } = readPlan(kernel, root, file);
  if (error) return refuse(error);
  const wave = plan.waves.find((w) => w.id === o.wave);
  if (!wave) return refuse(`${file} has no wave ${o.wave}`);
  if (o.command !== undefined && !commandsOf(wave.gate).includes(o.command.trim())) return refuse(`"${o.command}" is not a command of the gate of ${o.wave}`);

  const d = JSON.parse(fs.readFileSync(new URL(`../registers/${ID}.json`, import.meta.url), 'utf8'));
  const place = kernel.rowsFile(root, ID);
  if (place.error && !place.missing) return refuse(place.error);
  if (place.file && !place.file.endsWith('.json')) return refuse(`${ID} is kept as a CSV, which this script does not rewrite: add the row by hand`);
  const kept = place.file ? kernel.readRows(place.file, d) : { rows: [] };
  if (kept.error) return refuse(`${ID} ${kept.error}`);

  const today = kernel.today();
  const on = o.on ?? today;
  const next = change(kept.rows, o, file, on);
  if (next.error) return refuse(next.error);
  const days = [on, o['export-on']].filter((v) => v !== undefined);
  for (const v of days) if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || new Date(`${v}T00:00:00Z`).toJSON()?.slice(0, 10) !== v || v > on || v > today) return refuse(`${v} is not a day up to today`);
  if (o.reported !== undefined && !d.fields.reported.values.includes(o.reported)) return refuse(`--reported is one of ${d.fields.reported.values.join(', ')}`);

  const to = place.file ?? path.join(kernel.paths(root).base, 'registers', `${ID}.json`);
  try { safeWrite(root, to, `${JSON.stringify({ register: ID, rows: next.rows }, null, 2)}\n`); } catch (e) { return refuse(e.message); }
  check.fact(next.said);
  return check.finish({ limit: LIMIT, json: o.json });
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
