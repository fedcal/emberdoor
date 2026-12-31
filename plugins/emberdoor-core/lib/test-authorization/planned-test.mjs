/**
 * Is one planned test covered by the written permission it names? Used by the check a person runs and by the gate that reads
 * every command, so the two can never disagree.
 *
 *   judgePlanned(test, { tests, authorisations, now, kernel })   { id, authorisation, reasons, notes, startsNow, respect }
 */
import { judge, otherRows } from './authorisation.mjs';
import { contractProblems } from './contract.mjs';

/** What the people who run the test must know and respect. It travels with every answer, also with --json. */
const respectOf = (a) => ({
  stopWhen: a.haltingCriteria, emergencyContact: a.emergencyContact, emergencyReach: a.emergencyReach, prohibited: a.prohibited ?? null, outOfScope: a.outOfScope ?? [],
});

/** One row of security-tests against the permission it names, with everything the register engine found wrong in the two rows. */
export function judgePlanned(test, { tests, authorisations, now, kernel }) {
  const same = (a, b) => a !== undefined && kernel.normal(String(a)) === kernel.normal(String(b));
  const about = (register, id) => register.findings.filter((f) => f.id === null || same(f.id, id) || (id === undefined && !register.rows.some((r) => same(r.id, f.id))))
    .map((f) => ({ rule: f.rule, message: `${f.field ? `${f.field} ` : ''}${f.message}${f.why ? `. ${f.why}` : ''}` }));
  const lower = (v) => kernel.normal(String(v)).toLowerCase();
  const alike = authorisations.rows.filter((r) => r.id !== undefined && lower(r.id) === lower(test.authorisation));
  const found = alike.filter((r) => same(r.id, test.authorisation));
  const written = [...about(tests, test.id), ...(found.length ? about(authorisations, test.authorisation) : [])];
  if (alike.length > 1 && !written.length) written.push({ rule: 'authorisation-ambiguous', message: `two permissions differ only in letter case: ${alike.map((r) => r.id).join(', ')}` });
  if (test.state !== 'planned') written.push({ rule: 'not-planned', message: `it is recorded as ${kernel.show(test.state)}` });
  // A row the engine refuses may hold values of any type, so nothing more is computed from it.
  if (written.length || found.length !== 1) {
    if (!written.length) written.push({ rule: 'no-authorisation', message: 'it names no recorded permission' });
    return { id: test.id, authorisation: test.authorisation, reasons: written, notes: [], startsNow: false };
  }
  const verdict = judge({ test, authorisation: found[0], ...otherRows(found[0], authorisations.rows), now }, kernel);
  // The contract speaks last: where judge() has a reason of its own, that one says better what to do.
  const reasons = verdict.reasons.length ? verdict.reasons : contractProblems(found[0], kernel);
  return { id: test.id, authorisation: test.authorisation, startsAt: test.startsAt, endsAt: test.endsAt, respect: respectOf(found[0]), ...verdict, reasons, startsNow: verdict.startsNow && !reasons.length };
}
