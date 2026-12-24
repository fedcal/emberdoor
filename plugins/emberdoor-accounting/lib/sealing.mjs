/**
 * Writing seals: the only writer of the register journal-seals. Node standard library only.
 *
 *   sealEntries(root, by)          seals every entry that has no seal yet, when the journal keeps every rule
 *   closePeriod(root, id, by)      seals a period, when check-close finds nothing
 *   chain(seals, things, by)       the rows of the register with the new seals after the old ones
 *
 * Both return a report. With anything to look at or not measured, nothing is written. The new rows are put to
 * the check of the register before they are written, so that nothing is sealed that the next check refuses.
 */

import path from 'node:path';

import { overLimit } from './bounds.mjs';
import { codeOf, newReport } from './books.mjs';
import { checkClose, checkJournal } from './checks.mjs';
import { START, entryValue, fingerprint, periodValue } from './journal.mjs';
import { kernel } from './kernel.mjs';

const SEALS = 'journal-seals';
const MAX_NAME = 200;
const MAX_NAMED = 20;
const LATER = 'Nothing stops a later change. The check finds it, as long as the last seal is kept somewhere else.';
const nothing = (report) => ({ ...report, says: [], notes: [...report.notes, 'Nothing was sealed.'] });
const refuse = (report, why) => nothing({ ...report, unmeasured: [...report.unmeasured, why] });

/** Append seals after the last one, each chained to the one before. */
export function chain(seals, things, by) {
  const sealedOn = kernel.today();
  const rows = [...seals];
  for (const [covers, of, value] of things) {
    const previous = rows.at(-1)?.sha256 ?? START;
    rows.push({ id: `seal-${rows.length + 1}`, covers, of, previous, sha256: fingerprint(previous, covers, value), sealedOn, sealedBy: by });
  }
  return rows;
}

/** Why `by` cannot seal, or null: the rule the kernel has for whoever answers a decision. */
function nameProblem(root, by) {
  const { agents, problems } = kernel.agentNames({ root });
  if (problems.length) return `the names of the agents could not be read, so a name cannot be told from theirs: ${problems.map((p) => p.file).join(', ')}`;
  const [wrong] = kernel.valueProblems({ type: 'person' }, by, { agents });
  if (wrong) return `--by: ${wrong.message}`;
  if (by.length > MAX_NAME) return `--by: a name has at most ${MAX_NAME} characters`;
  return kernel.clean(by) === by.trim() ? null : '--by: the name holds characters nobody can see: type it again';
}

/** What the next check would say of these rows, or null when it would accept them. */
function rowsProblem(root, { on, loaded }, rows, text) {
  const { d } = loaded.registers.get(SEALS);
  const { findings, unmeasured } = kernel.checkRows(d, rows, { on, root, agents: loaded.agents });
  const said = [...unmeasured, ...findings.map((f) => `${f.id}: ${f.message}`), overLimit(text, false)].filter(Boolean);
  return said.length ? `the next check would refuse these seals: ${said.slice(0, 3).join('; ')}` : null;
}

/** Written beside the old file and renamed over it; stopped when somebody else sealed in the meantime. */
function write(root, { rows: read, loaded }, text) {
  const before = JSON.stringify(read[SEALS]);
  const now = () => { const at = kernel.rowsFile(root, SEALS); return at.missing ? [] : kernel.readRows(at.file ?? '', loaded.registers.get(SEALS).d).rows; };
  try {
    kernel.safeWrite(root, path.join(kernel.stateBase(root), 'registers', `${SEALS}.json`), text, {
      verify: (written) => {
        if (written !== text) throw new Error('the new seals were not written whole');
        if (JSON.stringify(now()) !== before) throw new Error('the seals changed while this ran: check again');
      },
    });
    return null;
  } catch (e) { return `the seals could not be written: ${e.message}`; }
}

function seal(root, { report, books }, things, by) {
  if (/\.csv$/i.test(kernel.rowsFile(root, SEALS).file ?? '')) return refuse(report, `${SEALS} is kept as a spreadsheet, and a seal is written as JSON: remove the .csv file after you put its rows in ${SEALS}.json`);
  const rows = chain(books.rows[SEALS], things, by);
  const text = `${JSON.stringify({ register: SEALS, rows }, null, 2)}\n`;
  const problem = rowsProblem(root, books, rows, text) ?? write(root, books, text);
  if (problem) return refuse(report, problem);
  const named = things.slice(0, MAX_NAMED).map(([covers, of]) => `${covers} ${kernel.brief(of)}`).join(', ');
  const more = things.length > MAX_NAMED ? ` and ${things.length - MAX_NAMED} more` : '';
  return { ...report, says: [LATER], notes: [`Sealed: ${named}${more}.`, `Last seal: ${rows.at(-1).sha256}. Send it to your accountant.`] };
}

export function sealEntries(root, by) {
  const wrong = nameProblem(root, by);
  if (wrong) return refuse(newReport(), wrong);
  const checked = checkJournal(root);
  if (codeOf(checked.report) !== 0) return nothing(checked.report);
  const { entries, unsealed } = checked.journal;
  if (!entries.size) return { ...checked.report, says: [], notes: ['The journal has no entries, so nothing was sealed.'] };
  if (!unsealed.length) return { ...checked.report, notes: ['Every entry already has a seal.'] };
  return seal(root, checked, unsealed.map((e) => ['entry', e.number, entryValue(e, checked.books.money)]), by);
}

export function closePeriod(root, id, by) {
  const wrong = nameProblem(root, by);
  if (wrong) return refuse(newReport(), wrong);
  const checked = checkClose(root, id);
  if (codeOf(checked.report) !== 0) return nothing(checked.report);
  const name = kernel.normal(checked.period.id);
  if (checked.journal.closed.has(name)) return { ...checked.report, notes: [`${name} is already closed.`] };
  return seal(root, checked, [['period', name, periodValue(checked.period)]], by);
}
