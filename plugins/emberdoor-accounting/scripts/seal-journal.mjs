#!/usr/bin/env node
/**
 * seal-journal: make entries final, or close a period. A person decides both.
 *
 *   node seal-journal.mjs entries --by "<person>" [--root <dir>] [--json]
 *   node seal-journal.mjs close <period> --by "<person>" [--root <dir>] [--json]
 *
 * `entries` seals every entry that has no seal yet, if check-journal answers 0. `close` seals a period, if
 * check-close answers 0. Writes .emberdoor/registers/journal-seals.json and nothing else. There is no command
 * that opens a closed period or removes a seal: a mistake is corrected by a new entry.
 *
 * EXIT CODES: 0 sealed, or already sealed · 1 findings, nothing written · 2 could not measure, nothing
 * written. Node >= 22, standard library and the kernel.
 */
import { newReport } from '../lib/books.mjs';
import { run } from '../lib/command.mjs';
import { closePeriod, sealEntries } from '../lib/sealing.mjs';

const usage = 'seal-journal.mjs entries | close <period>  --by "<person>" [--root <dir>] [--json]';

run({
  usage,
  names: ['by'],
  words: [1, 2],
  work: ({ root, args }) => {
    const [what, period] = args.rest;
    const known = what === 'entries' ? period === undefined : what === 'close' && period !== undefined;
    if (!known || !args.by) return { ...newReport(), unmeasured: [`usage: ${usage}`] };
    return what === 'entries' ? sealEntries(root, args.by) : closePeriod(root, period, args.by);
  },
});
