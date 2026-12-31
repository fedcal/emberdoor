#!/usr/bin/env node
/**
 * Is there a pack for each country this work is about?
 *
 *   node pack-coverage.mjs --kind tax|jurisdiction|standard --jurisdictions IT,IN [--on YYYY-MM-DD] [--json] [--plugins-dir <dir>]
 *
 * Run it before a check that reads a pack. Exit 0: each country has one. 1: the pack of one had to be read again.
 * 2: one has none ("no tax pack for IN"), whatever the others answer. With --json each gap has a `limitation`,
 * the sentence to put into limitations[] of the workpaper. No pack is ever used for another country.
 */
import path from 'node:path';

import { projectRoot } from '../lib/emberdoor.mjs';
import { JURISDICTION, KINDS, coverage } from '../lib/pack-coverage.mjs';
import { loadEnabledPacks } from '../lib/packs.mjs';
import { brief, isDate, printJson } from '../lib/register-values.mjs';
import { today } from '../lib/registers.mjs';

const USAGE = `usage: pack-coverage.mjs --kind ${KINDS.join('|')} --jurisdictions <code>,<code> [--on YYYY-MM-DD] [--json] [--plugins-dir <dir>]
a code is that of ISO 3166 (IT, IN, GB), with a state after it if there is one (US-CA), or EU`;
const NAMES = ['kind', 'jurisdictions', 'on', 'plugins-dir'];

function parse(argv) {
  const opt = { on: today() };
  for (let i = 0; i < argv.length; i += 1) {
    const name = argv[i].slice(2);
    if (argv[i] === '--json') opt.json = true;
    else if (argv[i].startsWith('--') && NAMES.includes(name) && argv[i + 1] !== undefined) { i += 1; opt[name] = argv[i]; } else return null;
  }
  const list = (opt.jurisdictions ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return KINDS.includes(opt.kind) && isDate(opt.on) && list.length && list.every((j) => JURISDICTION.test(j)) ? { ...opt, list } : null;
}

const opt = parse(process.argv.slice(2));
if (!opt) { console.error(USAGE); process.exitCode = 2; } else {
  const own = opt['plugins-dir'];
  const loaded = loadEnabledPacks({ root: projectRoot(process.cwd()), ...(own ? { pluginsDir: path.resolve(own), enabled: null } : {}) });
  const installed = own ? loaded : loadEnabledPacks({ root: projectRoot(process.cwd()), enabled: null });
  const { code, rows } = coverage({ kind: opt.kind, jurisdictions: opt.list, on: opt.on, loaded, installed });
  if (opt.json) console.log(printJson({ code, on: opt.on, kind: opt.kind, rows }));
  else {
    for (const r of rows) {
      if (r.state === 'not-covered') [`could not measure: ${brief(r.message)}`, ...r.questions.map((q) => `  ask an adviser in ${r.jurisdiction}: ${q}`)].forEach((l) => console.error(l));
      else console.log(`${r.jurisdiction}  ${r.state === 'expired' ? 'expired' : `has the pack ${brief(r.pack)}`}: ${brief(r.message)}`);
    }
  }
  if (!opt.json && rows.some((r) => r.state === 'has-pack')) console.log('A pack does not hold every rule of a country: read its scope (emberdoor packs show <pack>).');
  process.exitCode = code;
}
