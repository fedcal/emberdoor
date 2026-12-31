#!/usr/bin/env node
// Is each row of the catalogue of standards complete, and does it repeat too much text of a standard?
//
//   node catalogue-lint.mjs [<catalogue.json>] [--on YYYY-MM-DD] [--json]
//
// Without a file it reads the catalogue and the flows of this plugin, and the packs of every plugin that ships some. With --on it also says which rows
// had to be read again before that day.
// Exit 0 nothing found; 1 a row is wrong or quotes too much, or a control of a sold standard does not say that it is ours; 2 a file is missing or cannot be read. 2 wins over 1.
import fs from 'node:fs';
import path from 'node:path';
import { isDay } from '../lib/catalogue.mjs';
import { readArgs, report, runCommand } from '../lib/check-command.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { notOurs, PACK_PLUGINS } from '../lib/own-words.mjs';
import { overQuoted } from '../lib/quotation.mjs';
import { siblingPlugin } from '../lib/siblings.mjs';
import { CATALOGUE, controlLinks, packsIn, PLUGIN_ROOT, readJson, wrongIn } from '../lib/standards-catalogue.mjs';

const BOUNDARY = 'this reads what the files say. It opens no page of a publisher, so it does not know whether an edition is still the current one, and it cannot see text that was copied without quotation marks.';

const rowParts = (value) => value.rows.map((r, i) => ({ name: r?.id ?? `row ${i + 1}`, value: r }));

/** The quotations in the packs: one file at a time, because the limit counts per file. */
const packQuotes = (packs) => [...packs.values()].flatMap((p) => overQuoted([
  { name: p.pack.id, value: p.pack }, ...p.controls.map((c) => ({ name: `${p.pack.id}, ${c.controlId}`, value: c })),
]));

/** The packs of every plugin that is installed: no quotation too many, and no sold standard without its mark. */
function inPacks(unmeasured) {
  const read = PACK_PLUGINS.map((n) => siblingPlugin(n)).filter(Boolean).map((dir) => path.join(dir, 'packs')).filter((dir) => fs.existsSync(dir)).map(packsIn);
  unmeasured.push(...read.filter((r) => r.why).map((r) => r.why).filter((w) => !unmeasured.includes(w)));
  return read.filter((r) => r.packs).flatMap(({ packs }) => [...packQuotes(packs), ...notOurs(packs)]);
}

function lint(file, { on, unmeasured }) {
  const { value, why } = readJson(file);
  if (why) { unmeasured.push(why); return { findings: [], rows: 0 }; }
  const own = packsIn(path.join(PLUGIN_ROOT, 'packs'));
  const legalAt = siblingPlugin('emberdoor-legal');
  const legal = legalAt ? packsIn(path.join(legalAt, 'packs')) : { why: 'the plugin emberdoor-legal is not here, so no link to a law was followed' };
  for (const x of [own, legal]) if (x.why) unmeasured.push(x.why);
  const wrong = wrongIn(value, { packs: own.packs, legal: legal.packs && controlLinks(legal.packs) });
  if (!wrong) { unmeasured.push(`${file} is not a catalogue: it needs rows, sources and domains`); return { findings: [], rows: 0 }; }
  const late = on ? value.rows.filter((r) => isDay(r?.expires) && r.expires < on).map((r) => `${r.id}: had to be read again by ${r.expires}`) : [];
  return { findings: [...wrong, ...overQuoted(rowParts(value)), ...late, ...(file === CATALOGUE ? inPacks(unmeasured) : [])], rows: value.rows.length };
}

function flowQuotes(unmeasured) {
  const { value, why } = readJson(path.join(PLUGIN_ROOT, 'data', 'flows.json'));
  if (why || !Array.isArray(value?.rows)) { unmeasured.push(why ?? 'data/flows.json holds no rows'); return []; }
  return overQuoted(rowParts(value));
}

export function run(argv) {
  const args = readArgs(argv, { values: ['--on'] });
  if (args.paths.length > 1) args.problems.push('one catalogue at a time');
  if (args.on !== undefined && !isDay(args.on)) args.problems.push(`--on needs a day as YYYY-MM-DD, not "${args.on}"`);
  if (args.problems.length) throw new Error(args.problems.join('; '));
  const file = args.paths[0] ? path.resolve(args.paths[0]) : CATALOGUE;
  const unmeasured = [];
  const { findings, rows } = lint(file, { on: args.on, unmeasured });
  if (file === CATALOGUE) findings.push(...flowQuotes(unmeasured));
  return report({ file, rows, findings, unmeasured, boundary: BOUNDARY }, {
    json: args.json, say: (f) => f, last: `${rows} row(s) read, ${findings.length} finding(s), ${unmeasured.length} not measured`,
  });
}

if (startedDirectly(import.meta.url)) runCommand(run);
