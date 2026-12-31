#!/usr/bin/env node
/**
 * The connector catalogue against its rules (ROADMAP M70).
 * `node check-connectors.mjs [--catalogue <file>] [--today YYYY-MM-DD]`
 * Exit 0 clean, 1 violations, 2 could not measure (unreadable, or an entry past `expires`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogueProblems } from '../lib/connectors.mjs';
import { loadOutwardTools } from '../lib/outward-tools.mjs';
import { oneLine } from '../lib/emberdoor.mjs';
import { isDay } from '../lib/plain-values.mjs';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');

function main(argv) {
  const value = (flag, fallback) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : fallback);
  const file = value('--catalogue', path.join(DATA, 'connectors.json'));
  const today = value('--today', new Date().toISOString().slice(0, 10));
  if (!isDay(today)) throw new Error(`--today must be a day of the calendar, YYYY-MM-DD, not ${today}`);
  const { table, error } = loadOutwardTools(path.join(DATA, 'outward-tools.json'));
  if (error) throw new Error(error);
  const doc = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
  const problems = catalogueProblems(doc, table);
  for (const p of problems) console.log(oneLine(`FAIL ${p}`));
  if (problems.length) return 1;
  const stale = doc.connectors.filter((c) => c.expires < today).map((c) => `${c.id} (${c.expires})`);
  if (stale.length) {
    console.log(`could-not-measure: past "expires", to be read again at the source: ${stale.join(', ')}`);
    return 2;
  }
  const verified = doc.connectors.filter((c) => c.verified).length;
  console.log(`${doc.connectors.length} entries, ${verified} verified; the rest say what was not established.`);
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  console.log(oneLine(`could-not-measure: ${e.code || e.message}`));
  process.exitCode = 2;
}
