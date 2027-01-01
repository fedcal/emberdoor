#!/usr/bin/env node
/**
 * Which Claude surfaces refuse a plugin, and which of its parts each one ignores.
 *
 *   node scripts/surface-check.mjs <plugin folder> [--target <name>] [--json]
 *
 * Exit 0: no selected surface is documented to refuse the plugin. 1: at least one refuses it.
 * 2: could not check (no plugin.json, unreadable or invalid data, unknown target).
 * It reads scripts/data/surfaces.json: what vendor pages said on a date, not a measurement.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { printJson, visibleLine } from '../plugins/emberdoor-core/lib/printable.mjs';
import { DATA_REL, readSurfaces, validateSurfaces, checkPlugin } from './lib/surfaces.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function main(argv) {
  const args = [...argv];
  let target = null;
  let asJson = false;
  const folders = [];
  while (args.length) {
    const a = args.shift();
    if (a === '--json') asJson = true;
    else if (a === '--target') { target = args.shift() ?? ''; }
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else folders.push(a);
  }
  if (folders.length !== 1) throw new Error('give exactly one plugin folder');
  const data = readSurfaces(path.join(ROOT, DATA_REL));
  const { errors, due } = validateSurfaces(data);
  if (errors.length) throw new Error(`${DATA_REL} is invalid: ${errors[0]}`);
  const rows = checkPlugin(path.resolve(folders[0]), data, target);
  if (!rows.length) throw new Error(`unknown target ${JSON.stringify(target)}; known: ${[...new Set(data.surfaces.map((s) => s.target))].join(', ')}`);
  const refused = rows.filter((r) => r.refused.length);
  if (asJson) console.log(printJson({ rows, due }));
  else {
    for (const r of rows) {
      const notes = [['refuses the plugin because of', r.refused], ['ignores', r.ignored], ['limits', r.limited], ['says nothing about', r.notDocumented]]
        .filter(([, list]) => list.length).map(([verb, list]) => `${verb} ${list.join(', ')}`);
      console.log(`${r.refused.length ? 'REFUSED' : 'ok     '} ${visibleLine(`${r.name}${notes.length ? `: ${notes.join('; ')}` : ''}`)}`);
    }
    if (due.length) console.log(`\nDue for a new reading (older than ${data.staleAfterDays} days): ${due.join(', ')}`);
    console.log(`\nAs documented on the dates in ${DATA_REL}, not measured. ${refused.length} of ${rows.length} surfaces refuse this plugin.`);
  }
  return refused.length ? 1 : 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  console.error(visibleLine(`surface-check: could not check: ${e.message}`));
  process.exitCode = 2;
}
