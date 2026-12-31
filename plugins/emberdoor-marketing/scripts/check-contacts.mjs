#!/usr/bin/env node
// Does every contact record where the address came from, when, and on what basis? Prints row numbers,
// never an address.
//
//   node check-contacts.mjs <contacts.csv> [--root <project>]
//
// Columns: source, sourceDate, basis (and whatever holds the address).
import { check, isDay, isStated } from '../lib/inputs.mjs';

check(import.meta.url, {
  title: 'contact list provenance',
  notCovered: 'whether a basis is valid (emberdoor-legal). Nobody is written to.',
}, ({ args, csv, found, missing, note }) => {
  if (!args._[0]) { missing('contacts', 'no file was given'); return; }
  const rows = csv(args._[0], ['source', 'sourceDate', 'basis']);
  if (!rows) return;
  for (const [i, r] of rows.entries()) {
    const at = `row ${i + 2}`;
    if (!isStated(r.source) || !isDay(r.sourceDate)) found(at, 'has no source with its date');
    if (!isStated(r.basis)) found(at, 'records no basis');
  }
  const [, most] = [...Map.groupBy(rows.filter((r) => r.source), (r) => r.source)].map(([k, v]) => [k, v.length]).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  note(`${rows.length} contact(s); the largest single source gave ${((most / rows.length) * 100).toFixed(0)}%`);
});
