#!/usr/bin/env node
// Every standard that Emberdoor knows of, and what it does with each one.
//
//   node standards-list.mjs [--domain <domain>] [--adopted] [--root <project>] [--json]
//
// --adopted shows only what the profile of the project adopts (.emberdoor/compliance/profile.json, the facts "adopts.*").
// A standard without a pack is printed as "catalogued, no checks": nothing here looks at it.
// Exit 0 the list was printed; 2 the catalogue or the profile cannot be read, or the domain does not exist.
import { startedDirectly } from '../lib/entry.mjs';
import { readArgs, runCommand } from '../lib/check-command.mjs';
import { clean } from '../lib/printable.mjs';
import { adoptedIn, profileNote, profileOf } from '../lib/adopted.mjs';
import { CATALOGUE, packOf, readJson } from '../lib/standards-catalogue.mjs';

const CAN = {
  certification: 'an accredited body can certify', attestation: 'a practitioner can attest, which is no certificate', assessment: 'an assessor can assess',
  'self-declared': 'the organisation declares it itself', none: 'not a document to be certified against', unknown: 'who can certify: not known, see the question in the catalogue',
};
const known = (v, words) => (v === 'unknown' ? words : v);

function doing(row) {
  if (row.class.value === 'law') return row.legalLinks.length ? `law, ${row.legalLinks.length} link(s) to the legal packs` : 'law, no legal pack covers it yet';
  if (packOf(row)) return `pack ${packOf(row)}`;
  return row.pack === 'none' ? 'catalogued, no checks' : `catalogued, no checks yet (${row.pack})`;
}

const line = (r) => `${r.id} | ${r.number}, edition ${known(r.edition.value, 'not known')} | ${r.class.value} | ${CAN[r.certifiable.value]} | ${doing(r)}`;

export function run(argv) {
  const flag = argv.includes('--adopted');
  const args = readArgs(argv.filter((a) => a !== '--adopted'), { values: ['--domain'] });
  const { value, why } = readJson(CATALOGUE);
  if (why) throw new Error(why);
  if (args.paths.length) args.problems.push(`${args.paths[0]} is not expected`);
  if (args.domain !== undefined && !value.domains.includes(args.domain)) args.problems.push(`--domain takes one of ${value.domains.join(', ')}`);
  if (args.problems.length) throw new Error(args.problems.join('; '));
  let rows = value.rows.filter((r) => !args.domain || r.domains.includes(args.domain));
  if (flag) {
    const profile = profileOf(args.root);
    if (profile.why) throw new Error(profile.why);
    if (profile.absent) throw new Error(`${profile.file} is not there, so nothing says what this project adopted`);
    if (profileNote(args.root)) console.error(profileNote(args.root));
    rows = adoptedIn(rows, profile.facts);
  }
  if (args.json) console.log(JSON.stringify(rows, null, 2));
  else console.log([...rows.map(line), `${rows.length} of ${value.rows.length} standards. Nothing here says that a project meets one.`].map(clean).join('\n'));
  return 0;
}

if (startedDirectly(import.meta.url)) runCommand(run);
