/**
 * The real answers behind the two seams of the rules (lib/seams.mjs), for one run. Node standard library only.
 *
 *   createProofs({ git, root, kernel, main }) ->
 *     read(kind, id, facts)     facts that this run read from the platforms; the rules see nothing else
 *     seams(ledger)             { receipt, promotion, times } for the record as it is now
 *     candidates(ledger)        lib/candidate.mjs for the same record
 *     tasksOf(release, at)      the facts of its items as they were at a moment
 *
 * A release needs the facts of every item it carries before the rules look at it, and the rules ask no platform: so
 * lib/plan.mjs reads them first. An item that could not be read is null, and gives could-not-measure.
 */
import { createCandidates } from './candidate.mjs';
import { viewAt } from './facts.mjs';
import { firstReason, judgeRelease, verdictOf } from './promotion.mjs';

const STATUS = { allowed: 'pass', refused: 'fail', 'could-not-measure': 'could-not-measure' };

export function createProofs({ git, root, kernel, main }) {
  const tasks = new Map();
  let line;
  const mainLine = () => { line = line === undefined ? main() : line; return line; };
  const candidates = (ledger) => createCandidates({ git, root, kernel, evidence: ledger.evidence, main: mainLine });
  const tasksOf = (release, at) => new Map(release.items.map((id) => [id, tasks.get(id) ? viewAt(tasks.get(id), at) : null]));

  function seams(ledger) {
    const look = candidates(ledger);
    return {
      times: () => [...(ledger.evidence?.values() ?? [])].map((e) => e.publishedAt),
      receipt: (candidate, { at }) => look.receipt(candidate, at),
      promotion(release, role, { tenant, at, cutAt }) {
        const to = tenant.environments.find((e) => e.role === role) ?? null;
        const checks = judgeRelease({ tenant, to, name: role, release, tasks: tasksOf(release, at), candidates: look, at, cutAt });
        return { status: STATUS[verdictOf(checks)], reason: firstReason(checks), ref: `promotion/${release.id}` };
      },
    };
  }
  return { read: (kind, id, facts) => { if (kind === 'task') tasks.set(id, facts); }, seams, candidates, tasksOf };
}
