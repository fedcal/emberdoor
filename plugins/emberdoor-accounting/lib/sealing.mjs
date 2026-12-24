/**
 * Writing seals: the only writer of the register journal-seals. Node standard library only.
 *
 *   sealEntries(root, by)          seals every entry that has no seal yet, when the journal keeps every rule
 *   closePeriod(root, id, by)      seals a period, when check-close finds nothing
 *
 * Both return a report. With anything to look at or not measured, nothing is written.
 */

import fs from 'node:fs';
import path from 'node:path';

import { codeOf } from './books.mjs';
import { checkClose, checkJournal } from './checks.mjs';
import { START, entryValue, fingerprint, periodValue } from './journal.mjs';
import { kernel } from './kernel.mjs';

const SEALS = 'journal-seals';
const refuse = (report, why) => ({ ...report, unmeasured: [...report.unmeasured, why] });
const nothing = (report) => ({ ...report, notes: [...report.notes, 'Nothing was sealed.'] });

/** Append seals after the last one, each chained to the one before. */
function chain(seals, things, by) {
  const sealedOn = kernel.today();
  return things.reduce((rows, [covers, of, value]) => {
    const previous = rows.at(-1)?.sha256 ?? START;
    return [...rows, { id: `seal-${rows.length + 1}`, covers, of, previous, sha256: fingerprint(previous, covers, value), sealedOn, sealedBy: by }];
  }, seals);
}

/** Written beside the old file and renamed over it, so a stop half way leaves the old one whole. */
function write(root, rows) {
  const dir = path.join(kernel.paths(root).base, 'registers');
  const inside = path.relative(fs.realpathSync(root), fs.realpathSync(dir));
  if (inside.startsWith('..') || path.isAbsolute(inside)) return 'the folder of the registers leads outside the project';
  const file = path.join(dir, `${SEALS}.json`);
  const draft = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(draft, `${JSON.stringify({ register: SEALS, rows }, null, 2)}\n`, { flag: 'wx' });
  fs.renameSync(draft, file);
  return null;
}

function seal(root, { report, books }, things, by) {
  const wrong = kernel.valueProblems({ type: 'person' }, by, { on: books.on, root });
  if (wrong.length) return nothing(refuse(report, `--by: ${wrong[0].message}`));
  if (fs.existsSync(path.join(kernel.paths(root).base, 'registers', `${SEALS}.csv`))) return nothing(refuse(report, `${SEALS} is kept as a spreadsheet, and a seal is written as JSON: remove the .csv file after you put its rows in ${SEALS}.json`));
  const rows = chain(books.rows[SEALS], things, by);
  const problem = write(root, rows);
  if (problem) return nothing(refuse(report, problem));
  return { ...report, notes: [`Sealed: ${things.map(([covers, of]) => `${covers} ${of}`).join(', ')}.`, `Last seal: ${rows.at(-1).sha256}. Send it to your accountant.`] };
}

export function sealEntries(root, by) {
  const checked = checkJournal(root);
  if (codeOf(checked.report) !== 0) return nothing(checked.report);
  const { unsealed } = checked.journal;
  if (!unsealed.length) return { ...checked.report, notes: ['Every entry already has a seal.'] };
  return seal(root, checked, unsealed.map((e) => ['entry', e.number, entryValue(e, checked.books.money)]), by);
}

export function closePeriod(root, id, by) {
  const checked = checkClose(root, id);
  if (codeOf(checked.report) !== 0) return nothing(checked.report);
  const name = kernel.normal(checked.period.id);
  if (checked.journal.closed.has(name)) return { ...checked.report, notes: [`${name} is already closed.`] };
  return seal(root, checked, [['period', name, periodValue(checked.period)]], by);
}
