/**
 * The real answers behind the two seams of the rules (lib/seams.mjs), for one run. Node standard library only.
 *
 *   createProofs({ git, root, kernel, main, fileOf, now }) ->
 *     read(kind, id, facts)     facts that this run read from the platforms; the rules see nothing else
 *     environment(id, answer)   what happened in one environment: { runs } or { reason }
 *     extra(tenant, to, at, ledger)     the checks that are about the environment and not about the release
 *     live(id, answer)          the facts of a release that ran in production before the one that is judged
 *     hotfix(ledger, tenant, release, at)   lib/hotfix.mjs for that release: does it skip development, and what does it owe?
 *     clock(ledger, release)    the checks on what the platforms date later than `now`: lib/clock.mjs
 *     runsRead()                [{ environment, run }] that this run read
 *     seams(ledger)             { receipt, promotion, times } for the record as it is now
 *     candidates(ledger)        lib/candidate.mjs for the same record
 *     tasksOf(release, at)      the facts of its items as they were at a moment
 *
 * A release needs the facts of every item it carries before the rules look at it, and the rules ask no platform: so
 * lib/plan.mjs reads them first. An item that could not be read is null, and gives could-not-measure.
 */
import { writersOf } from './authors.mjs';
import { createCandidates } from './candidate.mjs';
import { clockProblem } from './clock.mjs';
import { createLook } from './contains.mjs';
import { environmentChecks, wayBack } from './environment-runs.mjs';
import { viewAt } from './facts.mjs';
import { counting } from './history.mjs';
import { hotfixPart, liveAt } from './hotfix.mjs';
import { loadPlatforms } from './data.mjs';
import { onceProduction } from './once-production.mjs';
import { firstReason, judgeRelease, verdictOf } from './promotion.mjs';

const STATUS = { allowed: 'pass', refused: 'fail', 'could-not-measure': 'could-not-measure' };

/** The environments of development that a hotfix did not go through, for the step of the record. */
const skippedBy = (tenant, { from }) => tenant.environments.filter((e) => e.role === 'development').map((e) => ({ ref: `release/${from}`, environment: e.id, status: 'hotfix' }));

export function createProofs({ git, root, kernel, main, fileOf, now }) {
  const tasks = new Map();
  const environments = new Map();
  const lives = new Map();
  const look = createLook(git);
  const input = (tenant, to, at, ledger) => ({ tenant, to, at, environments, fileOf, copies: ledger?.runs ?? [] });
  let line;
  const mainLine = () => { line = line === undefined ? main() : line; return line; };
  const candidates = (ledger) => createCandidates({ git, root, kernel, evidence: ledger.evidence, main: mainLine });
  const tasksOf = (release, at) => new Map(release.items.map((id) => [id, tasks.get(id) ? viewAt(tasks.get(id), at) : null]));

  /** Every merge of its items that this run read, also one that came after the moment that is asked about. */
  const landedOf = (release) => release.items.flatMap((id) => tasks.get(id)?.changes ?? []).map((c) => c.merged?.commit).filter(Boolean);
  /** Has the record gone past the question already? Then it is asked again, and not for the first time. */
  const isNew = (ledger, release) => !counting(ledger.subjects.release.get(release.id) ?? []).some((s) => s.to === 'awaiting_approval');

  /** The items of the running release are looked at as well: what they changed has to be in the next one. */
  function hotfix(ledger, tenant, release, at, fresh = true) {
    const id = liveAt(ledger.subjects.release, at, release.id);
    const answer = id === null ? null : { id, ...(lives.get(id) ?? { facts: null }) };
    const live = answer?.facts ? { ...answer, facts: viewAt(answer.facts, at) } : answer;
    const items = new Map([...tasksOf(live?.facts ?? { items: [] }, at), ...tasksOf(release, at)]);
    const production = tenant.environments.find((e) => e.role === 'production')?.id ?? null;
    return hotfixPart({ release, tasks: items, live, production, line: mainLine() ?? { commits: [], complete: false }, landed: landedOf(release), fresh, git, look });
  }

  /** The items of a release, and the release that ran before it: what they say later than the clock here is not left out. */
  function clock(ledger, release) {
    const before = lives.get(liveAt(ledger.subjects.release, now, release.id))?.facts;
    const found = [...release.items.map((id) => [`clock:${id}`, clockProblem(tasks.get(id), now)]), ['clock:running-release', before && clockProblem(before, now)]];
    // A bad result of the running release does not refuse the next one, which may be its repair.
    return found.filter(([, p]) => p).map(([id, p]) => ({ id, status: id === 'clock:running-release' ? 'could-not-measure' : p.status, reason: p.reason, ref: p.ref }));
  }

  function seams(ledger) {
    const own = candidates(ledger);
    return {
      // No step is written with a moment that has not come yet on the clock here.
      times: () => [...[...(ledger.evidence?.values() ?? [])].map((e) => e.publishedAt), ...[...environments.values()].flatMap((e) => (e.runs ?? []).map((r) => r.at))].filter((t) => t <= now),
      receipt: (candidate, { at }) => own.receipt(candidate, at),
      promotion(release, role, { tenant, at, cutAt }) {
        const to = tenant.environments.find((e) => e.role === role) ?? null;
        const fresh = isNew(ledger, release);
        const path = hotfix(ledger, tenant, release, at, fresh);
        const extra = [...(fresh ? clock(ledger, release) : []), ...path.checks, ...environmentChecks({ ...input(tenant, to, at, ledger), past: true })];
        const checks = judgeRelease({ tenant, to, name: role, release, tasks: tasksOf(release, at), candidates: own, at, cutAt, skipDevelopment: path.hotfix, extra });
        return { status: STATUS[verdictOf(checks)], reason: firstReason(checks), ref: `promotion/${release.id}`, writers: writersOf(tasksOf(release, at)), ...(path.hotfix ? { skipped: skippedBy(tenant, path) } : {}) };
      },
    };
  }
  return {
    live: (id, answer) => { lives.set(id, answer); },
    hotfix, clock,
    environment: (id, answer) => { environments.set(id, answer); },
    extra: (tenant, to, at, ledger) => [...onceProduction({ git, line: mainLine(), fileOf, anyCase: loadPlatforms().forge[tenant.forge?.provider]?.environmentNames?.anyCase === true }, to), ...environmentChecks(input(tenant, to, at, ledger))],
    wayBack: (tenant, to, at, ledger) => wayBack(input(tenant, to, at, ledger)),
    runsRead: () => [...environments].flatMap(([environment, e]) => (e.runs ?? []).map((run) => ({ environment, run }))),
    read: (kind, id, facts) => { if (kind === 'task') tasks.set(id, facts); }, seams, candidates, tasksOf,
  };
}
