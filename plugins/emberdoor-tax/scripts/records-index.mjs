#!/usr/bin/env node
/**
 * records-index: every record of a tax year in one list, with the fingerprint of each file.
 *
 *   node records-index.mjs <year> --folder <dir> [--need income,expenses,bank] [--root <dir>] [--on YYYY-MM-DD] [--json]
 *     --workpaper [--by <agent or person>] [--engagement <id>] [--users self,professional-adviser]
 *
 * For a person with a trade of their own. It lists what is in the folder and says which of the needed
 * subfolders holds nothing. It opens no record to read what it says, and adds nothing up.
 *
 * EXIT CODES: 0 every file is listed · 1 findings (a needed folder with nothing, an empty file) · 2 could not
 * measure (no folder, no file, a file that cannot be read or lies outside the project). 2 wins over 1. It
 * writes only with --workpaper. Node >= 22, standard library and the kernel.
 */
import { run } from '../lib/command.mjs';
import { listRecords, recordsPaper } from '../lib/records.mjs';

run({
  usage: 'records-index.mjs <year> --folder <dir> [--need <a,b>] [--root <dir>] [--on YYYY-MM-DD] [--json] [--workpaper]',
  names: ['folder', 'need'],
  words: [1, 1],
  papers: true,
  boundary: 'This lists files. It does not say that a record is genuine, that none is missing, or how much tax there is.',
  work: ({ root, args }) => {
    if (!args.folder) return { unmeasured: ['in which folder are the records? (--folder)'] };
    const found = listRecords(root, args.folder, (args.need ?? '').split(',').map((s) => s.trim()).filter(Boolean));
    return { ...found.report, paper: () => recordsPaper(found, args.rest[0]) };
  },
});
