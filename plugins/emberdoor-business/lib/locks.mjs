/**
 * A decision may say `lockedUntil:`, and name in `releaseTriggers:` what would open it earlier. A decision that
 * replaces it before that day says why, on one line: `releaseReason:`, or `triggerFired:` with one of the named
 * triggers and what the command printed. Nothing here runs a command.
 */
const EMPTY = ['', '-', '\u2014', 'null', '~'];
const field = (doc, name) => {
  const key = Object.keys(doc.fields).find((k) => k.toLowerCase() === name.toLowerCase());
  const v = key ? doc.fields[key].trim() : '';
  return EMPTY.includes(v) ? null : v;
};
const numberOf = (s) => { const m = /(\d+)/.exec(String(s ?? '')); return m ? Number(m[1]) : null; };
/** "0009, 0001" and "ADR-0009; ADR-0001" are two decisions. A date in the line is none. */
const numbersOf = (s) => [...String(s ?? '').replace(/\d{4}-\d{2}-\d{2}/g, ' ').matchAll(/\d+/g)].map((m) => Number(m[0]));
const baseName = (file) => file.split(/[\\/]/).at(-1);

function released(old, next) {
  if (field(next, 'releaseReason')) return null;
  const fired = field(next, 'triggerFired');
  if (!fired) return 'no releaseReason and no triggerFired';
  const triggers = (field(old, 'releaseTriggers') ?? '').split(';').map((t) => t.trim().toLowerCase()).filter(Boolean);
  const named = triggers.some((t) => fired.toLowerCase().startsWith(t) && fired.length > t.length);
  return named ? null : 'triggerFired does not start with a trigger that the locked decision names, or does not say what was seen';
}

/** docs: { file, fields } of each decision. dayNumber: a date as a number of days, or null. */
export function lockProblems(docs, on, dayNumber) {
  const found = [];
  const unmeasured = [];
  const locked = docs.filter((d) => field(d, 'lockedUntil'));
  for (const old of locked) {
    const lockedUntil = field(old, 'lockedUntil');
    const until = dayNumber(lockedUntil);
    const number = numberOf(baseName(old.file));
    if (until === null || number === null) { unmeasured.push({ path: old.file, reason: until === null ? 'lockedUntil is not a YYYY-MM-DD date' : 'the file name has no number, so nothing can name it' }); continue; }
    // The link may be written in the new decision, in the old one, or in the status of the old one.
    const status = /superseded by\s+(.+)|sostituit[ao] da\s+(.+)/i.exec(field(old, 'status') ?? '');
    const heirs = numbersOf(field(old, 'supersededBy') ?? field(old, 'superseded by') ?? status?.[1] ?? status?.[2]);
    for (const next of docs.filter((d) => d !== old && (numbersOf(field(d, 'supersedes')).includes(number) || heirs.includes(numberOf(baseName(d.file)))))) {
      const day = dayNumber(field(next, 'date') ?? on);
      if (day === null) { unmeasured.push({ path: next.file, reason: 'its date is not a YYYY-MM-DD date' }); continue; }
      const problem = day < until ? released(old, next) : null;
      if (problem) found.push({ file: next.file, supersedes: old.file, lockedUntil, problem });
    }
  }
  return { decisions: docs.length, locked: locked.length, found, unmeasured };
}
