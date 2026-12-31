/**
 * `emberdoor delivery verify-ledger [--fetch]` (REQ-DELIV-017): is the record as it was written?
 *
 * Exit: 0 nothing wrong; 1 a problem, each with its place; 2 there is no record here to look at, or
 * only a part of its history. The report says what a pass proves and what it does not.
 */
import { createGit } from './git.mjs';
import { RECORD_BRANCH, openRecord } from './record-git.mjs';
import { readLedger } from './ledger.mjs';
import { nearEnd, newerSentence } from './record-format.mjs';
import { loadPlatforms } from './data.mjs';
import { repositoryOf } from './repository.mjs';
import { readTenant } from './tenant.mjs';
import { clean, utcSeconds } from './text.mjs';

export const PROVES = Object.freeze([
  'Every step has the agreed form, is in order, and makes a move that the table allows.',
  'No step and no result was changed or removed after it was written, on the history this clone has.',
  'The branch was not rewritten or removed since this clone last read it.',
]);
export const DOES_NOT_PROVE = Object.freeze([
  'That a step or a result is true: one can be added by whoever may write to the branch, and it passes here.',
  'Which run wrote a step, and with which version of the delivery file: only that run said so.',
  'That the branch was not rewritten before this clone first read it.',
  'Receipts are held by the record only; for the rest, ask the platform that each step names.',
]);

/** The record as this clone has it, after a fetch when asked. */
export function openLedger(ctx, { fetch = false, remote } = {}) {
  const own = readTenant(ctx.root, ctx.kernel);
  if (!own.tenant) return { problem: { exitCode: 2, reason: `there is no valid tenant file: ${own.problems[0].text}` } };
  const git = createGit({ root: ctx.root, kernel: ctx.kernel, env: ctx.env, spawn: ctx.spawn });
  const record = openRecord({ git, remote, repository: repositoryOf(own.tenant.forge, loadPlatforms()) });
  const unfit = record.unfit();
  if (unfit) return { problem: { exitCode: 2, reason: unfit } };
  let rewritten = false;
  if (fetch) {
    const f = record.refresh(utcSeconds(ctx.now?.()));
    if (f.status !== 'ok') return { problem: { exitCode: 2, reason: f.reason } };
    rewritten = f.rewritten;
  }
  const { tip, fetchedAt } = record.lastSeen();
  if (!fetchedAt && !tip) return { problem: { exitCode: 2, reason: 'this clone never read the record: add --fetch' } };
  const ledger = readLedger(record.files(tip), { tenant: own.tenant.tenant, kernel: ctx.kernel });
  if (ledger.newer) return { problem: { exitCode: 2, reason: newerSentence(ledger.newer) } };
  return { tenant: own.tenant, git, record, tip, fetchedAt, rewritten, ledger };
}

const REWRITTEN = { path: RECORD_BRANCH, message: 'the branch was rewritten or removed since this clone last read it' };

export function verifyLedger(ctx, options = {}) {
  const base = {
    command: 'verify-ledger', format: 1, tenant: null, record: { branch: RECORD_BRANCH, tip: null, fetchedAt: null },
    steps: 0, results: 0, problems: [], notice: null, proves: [], doesNotProve: [...DOES_NOT_PROVE],
  };
  const o = openLedger(ctx, options);
  if (o.problem) return { ...base, ...o.problem, verdict: 'could-not-measure' };
  const history = o.tip ? o.record.history(o.tip) : { complete: true, problems: [] };
  const problems = [...(o.rewritten ? [REWRITTEN] : []), ...o.ledger.problems, ...history.problems]
    .map((p) => ({ path: clean(p.path), message: p.message }));
  const { task, release } = o.ledger.subjects;
  const count = (maps) => maps.flatMap((m) => [...m.values()]).reduce((n, list) => n + list.length, 0);
  const steps = count([task, release]);
  const results = count(Object.values(o.ledger.results));
  const report = { ...base, tenant: o.tenant.tenant, record: { branch: RECORD_BRANCH, tip: o.tip, fetchedAt: o.fetchedAt }, steps, results, problems, notice: nearEnd(o.ledger.size) };
  if (problems.length) return { ...report, verdict: 'findings', exitCode: 1, reason: null };
  if (!history.complete) return { ...report, verdict: 'could-not-measure', exitCode: 2, reason: 'this clone holds only a part of the history: fetch the branch in full' };
  return { ...report, verdict: 'intact', exitCode: 0, reason: null, proves: [...PROVES] };
}
