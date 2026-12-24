#!/usr/bin/env node
/**
 * check-test-authorisation: does a written permission cover each planned active security test?
 *
 *   node check-test-authorisation.mjs [--root <dir>] [--test <row id>] [--json]
 *
 * Reads .foundry/registers/security-tests and test-authorisations (.json or .csv). With no --test it judges
 * every test whose state is "planned". It compares text: it resolves no name, contacts nothing and starts nothing.
 *
 * EXIT CODES: 0 every test asked about is covered · 1 at least one is not, with every reason · 2 could not
 * tell: no permission recorded, no planned test, an unreadable file, or something that can be read in two ways or
 * that only the owner can answer. 2 wins over 1. Only 0 lets anybody prepare a test.
 * The day and the hour are those of this computer: there is no option to judge at another time, because that would
 * bring an expired permission back to life.
 *
 * LIMITS: a seatbelt, not a legal control. It cannot see a test nobody wrote down. Standard library only.
 */
import path from 'node:path';

import { judge, UNCLEAR } from '../lib/authorisation.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';

const USAGE = 'usage: check-test-authorisation.mjs [--root <dir>] [--test <row id>] [--json]';
const BOUNDARY = 'This compares what was written down. It does not say the signature is genuine, that the signer had the right to sign, or that the test is lawful: a person reads the signed document. It cannot see a test nobody recorded.';

function parse(argv) {
  const out = { root: '.', test: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const value = argv[i + 1];
    if (argv[i] === '--json') out.json = true;
    else if (['--root', '--test'].includes(argv[i]) && value !== undefined && !value.startsWith('--')) {
      out[argv[i].slice(2)] = value;
      i += 1;
    } else return { error: `${argv[i]} is not understood. ${USAGE}` };
  }
  return out;
}

/** Which rows to judge, or why there is nothing to judge. */
function chosen(rows, id, same) {
  if (id === null) {
    const planned = rows.filter((r) => !['done', 'stopped', 'cancelled'].includes(r.state));
    return planned.length ? { rows: planned } : { error: 'no test is planned, so nothing was compared' };
  }
  const named = rows.filter((r) => same(r.id, id));
  return named.length ? { rows: named } : { error: `no test is named "${id}"` };
}

const print = (row) => (typeof row.document?.sha256 === 'string' ? row.document.sha256.toLowerCase() : null);
const sameDocument = (a, rows) => rows.filter((r) => r !== a && print(a) !== null && print(r) === print(a));
/** What the people who run the test must know and respect. It travels with every answer, also with --json. */
const respectOf = (a) => ({
  stopWhen: a.haltingCriteria, emergencyContact: a.emergencyContact, emergencyReach: a.emergencyReach, prohibited: a.prohibited ?? null, outOfScope: a.outOfScope ?? [],
});

function judgeOne(test, { tests, authorisations, now, kernel }) {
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
  return { id: test.id, authorisation: test.authorisation, startsAt: test.startsAt, endsAt: test.endsAt, respect: respectOf(found[0]), ...judge({ test, authorisation: found[0], sameDocument: sameDocument(found[0], authorisations.rows), now }, kernel) };
}

/** One line of plain text: a row is data somebody typed, so it cannot add lines or move the cursor. */
const plain = (v) => String(v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ');

function render({ results, unmeasured, notices, code }) {
  const out = results.flatMap((r) => {
    if (r.reasons.length) return [`${r.id ?? '(no id)'}: NOT COVERED`, ...r.reasons.map((x) => `  ${x.rule}: ${x.message}`), ...r.notes.map((n) => `  note: ${n}`)];
    const c = r.respect;
    return [
      `${r.id}: covered by ${r.authorisation}, ${r.startsNow ? 'its time has begun' : `not before ${r.startsAt}`}, until ${r.endsAt}`,
      `  stop at once when: ${c.stopWhen}`,
      `  if something breaks call ${c.emergencyContact}, ${c.emergencyReach}`,
      ...(c.prohibited ? [`  forbidden in words, for a person to respect: ${c.prohibited}`] : []),
      ...c.outOfScope.map((x) => `  not to be touched: ${x}`),
      ...r.notes.map((n) => `  note: ${n}`),
    ];
  });
  out.push(...unmeasured.map((u) => `could not measure: ${u}`));
  out.push(['Every test asked about is covered by a written permission.', 'NOT COVERED: do not prepare or run it.', 'COULD NOT TELL: this is not a permission. Do not prepare or run anything.'][code]);
  return [...out, BOUNDARY, ...notices.map((n) => `Notice: ${n}`)].map(plain).join('\n');
}

export async function run(argv, { now = new Date(), out = console.log, env = process.env } = {}) {
  const args = parse(argv);
  const stop = (message) => { out(`could not measure: ${message}`); return 2; };
  if (args.error) return stop(args.error);
  const kernel = await loadKernel({ env });
  if (kernel.error) return stop(kernel.error);
  const root = path.resolve(args.root);
  const [authorisations, tests] = ['test-authorisations', 'security-tests'].map((id) => readRegister(kernel, id, { root, now }));
  const unmeasured = [...new Set([...authorisations.unmeasured.map((u) => `test-authorisations: ${u}`), ...tests.unmeasured.map((u) => `security-tests: ${u}`)])];
  const pick = chosen(tests.rows, args.test, (a, b) => a !== undefined && kernel.normal(String(a)) === kernel.normal(b));
  if (pick.error && !tests.unmeasured.length) unmeasured.push(pick.error);
  const results = (pick.rows ?? []).map((t) => judgeOne(t, { tests, authorisations, now, kernel }));
  const unsure = results.some((r) => r.reasons.some((x) => UNCLEAR.has(x.rule)));
  const code = unmeasured.length || unsure ? 2 : results.some((r) => r.reasons.length) ? 1 : 0;
  const report = { code, results, unmeasured, notices: authorisations.notices };
  out(args.json ? JSON.stringify({ ...report, results: results.map((r) => ({ ...r, covered: !r.reasons.length && !unmeasured.length })), boundary: BOUNDARY }, null, 2) : render(report));
  return code;
}

if (startedDirectly(import.meta.url)) {
  // An error nobody foresaw is not a permission either.
  process.exitCode = await run(process.argv.slice(2)).catch((e) => { console.log(`could not measure: ${e.message}`); return 2; });
}
