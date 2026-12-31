/**
 * From facts to steps. A pure function: no clock, no network, no file. Node standard library only.
 *
 *   advance({ kind, id, tenant, facts, steps, releases, seams, actor, limit }) -> [step]   the new steps
 *   replay(input)                                                              -> [step]   all of them, from nothing
 *
 * The facts are replayed in the order in which they happened: for each moment, every rule is applied
 * until none does. So the steps depend on what happened and not on when a run looked. A run that was
 * lost or killed changes nothing: the next one writes the same steps. The rules look only at the steps
 * that count (lib/history.mjs). `limit` is how many new steps are wanted at most: by default, all.
 *
 * What the seams read is a fact as well: `seams.times()` gives the moments of what only the record holds, a receipt for example.
 *
 * `delivers` is for a task whose release is live: lib/task-rules.mjs explains it. Without it every release
 * delivers what it lists, and none that does not list the task.
 */
import { createHash } from 'node:crypto';
import { BEFORE_MERGE, allowed } from './states.mjs';
import { lastOf, timesIn, verdictOf, viewAt } from './facts.mjs';
import { nextTask } from './task-rules.mjs';
import { nextRelease } from './release-rules.mjs';
import { SEAMS } from './seams.mjs';
import { REASSIGNED, counting, entries, reworkSince } from './history.mjs';
import { AUTHOR } from './authors.mjs';
import { sameAccount } from './decisions.mjs';
import { kindsIn } from './tenant.mjs';

const MAX_STEPS = 500;

/** The bytes of one step, the same on every system, and their hash. */
export const bytesOf = (step) => `${JSON.stringify(step, null, 2)}\n`;
export const hashOf = (bytes) => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;

/** One fact as an entry of `evidence`: only the fields the contract knows, and only when they are there. */
export function evidenceOf([kind, f]) {
  const keep = { status: kind === 'test' ? verdictOf(f) : f.status ?? f.kind, commit: f.commit, tree: f.tree, environment: f.environment, enforcement: f.enforcement, account: f.by ?? f.assignee, digests: f.digests };
  return { kind, ref: f.ref, ...Object.fromEntries(Object.entries(keep).filter(([, v]) => v !== undefined && v !== null)) };
}

/** The environments with a role, in promotion order. */
const withRole = (tenant, role) => tenant.environments.filter((e) => e.role === role).sort((a, b) => a.order - b.order);

/** The kinds of test a candidate has to pass: the ones the project names, unit tests and end-to-end tests unless skipped. */
export const requiredKinds = (t) => [...new Set(['unit', ...t.components.flatMap((c) => (c.results ?? []).map((r) => r.kind)), ...(t.endToEnd?.skip === true ? [] : ['end-to-end'])])];

/** What the rules need beside the facts, at one moment. */
function context({ kind, tenant, releases, seams, delivers }, steps, time) {
  const last = steps.at(-1);
  const began = entries(steps);
  const common = { enteredAt: began.at(-1)?.at ?? '', enteredBy: began.at(-1)?.cause.ref ?? null };
  if (kind === 'release') {
    return {
      ...common,
      cutAt: began.findLast((s) => s.to === 'cut')?.at ?? '',
      acceptance: withRole(tenant, 'acceptance'),
      production: withRole(tenant, 'production')[0] ?? null,
      promotion: (release, role) => seams.promotion(release, role, { tenant, at: time, cutAt: began.findLast((s) => s.to === 'cut')?.at ?? '' }),
    };
  }
  const development = withRole(tenant, 'development');
  return {
    ...common,
    required: requiredKinds(tenant),
    development: development.map((e) => e.id),
    kinds: Object.fromEntries(development.map((e) => [e.id, kindsIn(e)])),
    before: last?.to === 'blocked' ? last.from : null,
    reworkSince: reworkSince(steps),
    releases: viewAt(releases, time),
    delivers,
    receipt: (candidate) => seams.receipt(candidate, { at: time }),
  };
}

/** What every step says that comes after `last`, the last one written, whether it still counts or not. */
export const linkTo = ({ tenant, kind, id, actor }, last) => ({
  schema: 'delivery-step.v1', tenant: tenant.tenant, subject: { kind, id },
  seq: (last?.seq ?? 0) + 1, previous: last ? hashOf(bytesOf(last)) : null, from: last?.to ?? null, actor,
});

/**
 * `steps` are the ones that count, `written` the last one of the record, `time` the moment that is replayed.
 * A step is never dated before that moment: what made it possible may be a fact that it does not name, and
 * the next run goes on from the date of the last step.
 */
const accountIn = (steps) => steps.flatMap((s) => s.evidence).findLast((e) => e.kind === 'item' && e.account)?.account ?? null;
function makeStep(input, steps, written, found, time) {
  const last = steps.at(-1) ?? null;
  const at = [last?.at ?? '', time, ...found.uses.map(([, f]) => f.at)].reduce((a, b) => (b > a ? b : a));
  const assignee = found.uses.find(([k]) => k === 'item')?.[1].assignee ?? null;
  const before = accountIn(steps);
  const raise = assignee && !sameAccount(assignee, before) ? 1 : 0;
  return {
    ...linkTo(input, written), to: found.to,
    ...(input.kind === 'task' ? { assignment: (last?.assignment ?? 0) + raise } : {}),
    at, cause: { kind: found.cause[0], ref: found.cause[1].ref }, evidence: found.uses.map(evidenceOf),
  };
}

/** Who has the open task changed, and nothing else did: a step of its own, so that the next run says it (REQ-DELIV-028). */
function reassigned(input, steps, view) {
  const state = steps.at(-1)?.to;
  if (input.kind !== 'task' || !BEFORE_MERGE.includes(state)) return null;
  const item = lastOf(view.items, (i) => i.assignee);
  const before = accountIn(steps);
  return item && before && !sameAccount(item.assignee, before) ? { to: state, cause: [REASSIGNED, item], uses: [['item', item]] } : null;
}

export function advance(given) {
  const input = {
    ...given, limit: given.limit ?? MAX_STEPS + 1, releases: given.releases ?? [], seams: given.seams ?? SEAMS, actor: given.actor ?? { kind: 'engine' },
    delivers: given.delivers ?? ((r) => r.listed !== false),
  };
  const nextState = input.kind === 'task' ? nextTask : nextRelease;
  let steps = counting(input.steps);
  const from = steps.at(-1)?.at ?? '';
  const all = [...new Set([...timesIn(input.facts), ...timesIn(input.releases), ...(input.seams.times?.() ?? [])])].sort();
  const times = [...(from ? [from] : []), ...all.filter((t) => t > from)];
  let added = [];
  for (const time of times) {
    const view = viewAt(input.facts, time);
    while (added.length < input.limit) {
      const ctx = context(input, steps, time);
      const state = steps.at(-1)?.to ?? null;
      const moved = nextState(state, view, ctx);
      const found = moved ?? reassigned(input, steps, view);
      if (!found) break;
      if (moved && !allowed(input.kind, state, found.to, { before: ctx.before })) throw new Error(`a rule gave a move that is not in the table: ${state} to ${found.to}`);
      if (added.length >= MAX_STEPS) throw new Error(`more than ${MAX_STEPS} steps for one subject`);
      const step = makeStep(input, steps, added.at(-1) ?? input.steps.at(-1) ?? null, found, time);
      steps = [...steps, step];
      added = [...added, step];
    }
  }
  return added;
}

export const replay = (input) => advance({ ...input, steps: [] });

/** One text for one value, whatever the order of its keys and of its lists. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).sort().join()}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join()}}`;
  return JSON.stringify(value) ?? 'null';
}
export const sameContent = (a, b) => canonical(a) === canonical(b);

/** What a step says that the facts can say again. */
const said = ({ subject, from, to, at, assignment, cause, evidence }) => ({ subject, from, to, at, assignment, cause, evidence: evidence.filter((e) => e.kind !== AUTHOR) });

/**
 * Whether `given`, the step that the facts read now give at one place of the history, is the recorded one:
 * the same move and time, and every entry of its evidence with its account, verdict and digests. A step
 * that nobody can derive again was forged, or its facts are gone from the platform. `actor` is not
 * compared: which run wrote a step is something only that run said. Who wrote a change is not compared either: a platform can find
 * another account for a commit later, or none, and no state rests on it. The delivery file that it names is
 * the one the step is judged with (lib/settle.mjs).
 */
export const confirms = (given, step) => Boolean(given) && sameContent(said(given), said(step));
