#!/usr/bin/env node
/**
 * comms-check — does every audience hear the same figures and dates about one change?
 *
 *   node comms-check.mjs --facts <file> [--variants <glob>] [--root <dir>] [--json]
 *
 * The fact sheet is one text file of the project with the figures, dates, decisions and owners of the change. A
 * figure or a date in a variant that the sheet does not have is a finding. Without --variants the globs are
 * `business.commsVariants` in .emberdoor/config.json. This sends nothing.
 *
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: no fact sheet, a sheet with no figure and
 * no date, or no variant. Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { args, createCheck, projectText } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { figures, says } from '../lib/figures.mjs';
import { loadKernel } from '../lib/kernel.mjs';

const LIMIT = 'It compares figures and dates, not the meaning of the sentence, and it does not see a figure written in words.';
const MAX_FILES = 200;

function variants(root, globs) {
  const found = globs.flatMap((g) => fs.globSync(g, { cwd: root, exclude: (f) => ['node_modules', '.git'].includes(path.basename(String(f.name ?? f))) }));
  return [...new Set(found.map((f) => f.split(path.sep).join('/')))].filter((f) => fs.statSync(path.join(root, f)).isFile()).sort();
}

async function main(argv) {
  const o = args(argv, { values: ['facts', 'variants', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error || !o.facts) { check.unmeasured(o.error ?? 'name the fact sheet with --facts'); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  const facts = projectText(root, o.facts);
  if (facts.error) { check.unmeasured(`fact sheet: ${facts.error}`); return done(); }
  const sheet = figures(facts.text);
  if (!sheet.length) { check.unmeasured(`${o.facts} has no figure and no date, so there is nothing to compare with`); return done(); }

  const globs = o.variants ? [o.variants] : kernel.config(root)?.business?.commsVariants;
  if (!Array.isArray(globs) || !globs.length || globs.some((g) => typeof g !== 'string' || path.isAbsolute(g) || g.split(/[\\/]/).includes('..'))) {
    check.unmeasured('which files are the texts for each audience? Give --variants, or set business.commsVariants to a list of globs inside the project');
    return done();
  }
  const files = variants(root, globs).filter((f) => path.resolve(root, f) !== path.resolve(root, o.facts));
  if (!files.length) check.unmeasured(`no file matches ${globs.join(', ')}`);
  if (files.length > MAX_FILES) { check.unmeasured(`${files.length} files match, more than ${MAX_FILES}: name fewer`); return done(); }
  for (const file of files) {
    const read = projectText(root, file);
    if (read.error) { check.unmeasured(read.error); continue; }
    const said = figures(read.text);
    for (const x of said.filter((f) => !says(sheet, f))) check.find(x.kind === 'date' ? 'date-not-in-facts' : 'figure-not-in-facts', `${file}:${x.line} says ${x.written}, and the fact sheet does not`);
    check.fact(`${file}: ${said.length} figure(s) and date(s) compared`);
  }
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
