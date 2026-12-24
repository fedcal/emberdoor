/**
 * From facts to steps. A pure function: no clock, no network, no file. Node standard library only.
 *
 *   advance({ kind, id, tenant, facts, steps, releases, seams, actor }) -> [step]   the new steps
 *   replay(input)                                                       -> [step]   all of them, from nothing
 *
 * The facts are replayed in the order in which they happened: for each moment, every rule is applied
 * until none does. So the steps depend on what happened and not on when a run looked. A run that was
 * lost or killed changes nothing: the next one writes the same steps. `resumeAt` is the moment to go on
 * from after a step that a person stated: by default, the time of the last step.
 */
import { createHash } from 'node:crypto';
import { allowed } from './states.mjs';
import { timesIn, viewAt } from './facts.mjs';
import { nextTask } from './task-rules.mjs';
import { nextRelease } from './release-rules.mjs';
import { SEAMS } from './seams.mjs';
import { sameAccount } from './decisions.mjs';
import { kindsIn } from './tenant.mjs';

const MAX_STEPS = 500;

/** The bytes of one step, the same on every system, and their hash. */
export const bytesOf = (step) => `${JSON.stringify(step, null, 2)}\n`;
export const hashOf = (bytes) => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;

/** One fact as an entry of `evidence`: only the fields the contract knows, and only when they are there. */
export function evidenceOf([kind, f]) {
  const keep = { status: f.status ?? f.kind, commit: f.commit, tree: f.tree, environment: f.environment, enforcement: f.enforcement, account: f.by ?? f.assignee, digests: f.digests };
  return { kind, ref: f.ref, ...Object.fromEntries(Object.entries(keep).filter(([, v]) => v !== undefined && v !== null)) };
}

/** The environments with a role, in promotion order. */
const withRole = (tenant, role) => tenant.environments.filter((e) => e.role === role).sort((a, b) => a.order - b.order);

/** The kinds of test a candidate has to pass: the ones the project names, unit tests and end-to-end tests unless skipped. */
const requiredKinds = (t) => [...new Set(['unit', ...t.components.flatMap((c) => (c.results ?? []).map((r) => r.kind)), ...(t.endToEnd?.skip === true ? [] : ['end-to-end'])])];

/** What the rules need beside the facts, at one moment. */
function context({ kind, tenant, releases, seams }, steps, time) {
  const last = steps.at(-1);
  const common = { enteredAt: last?.at ?? '' };
  if (kind === 'release') {
    return {
      ...common,
      cutAt: steps.findLast((s) => s.to === 'cut')?.at ?? '',
      acceptance: withRole(tenant, 'acceptance'),
      production: withRole(tenant, 'production')[0] ?? null,
      approvers: tenant.approvers ?? {},
      promotion: seams.promotion,
    };
  }
  const development = withRole(tenant, 'development');
  return {
    ...common,
    required: requiredKinds(tenant),
    development: development.map((e) => e.id),
    kinds: Object.fromEntries(development.map((e) => [e.id, kindsIn(e)])),
    before: last?.to === 'blocked' ? last.from : null,
    reworkSince: steps.findLast((s) => s.from === 'in_release' && s.to === 'in_development')?.at ?? null,
    releases: viewAt(releases, time),
    receipt: seams.receipt,
  };
}

function makeStep(input, steps, found) {
  const last = steps.at(-1) ?? null;
  const at = [last?.at ?? '', ...found.uses.map(([, f]) => f.at)].reduce((a, b) => (b > a ? b : a));
  const assignee = found.uses.find(([k]) => k === 'item')?.[1].assignee ?? null;
  const before = steps.flatMap((s) => s.evidence).findLast((e) => e.kind === 'item' && e.account)?.account ?? null;
  const raise = assignee && !sameAccount(assignee, before) ? 1 : 0;
  return {
    schema: 'delivery-step.v1', tenant: input.tenant.tenant, subject: { kind: input.kind, id: input.id },
    seq: steps.length + 1, previous: last ? hashOf(bytesOf(last)) : null, from: last?.to ?? null, to: found.to,
    ...(input.kind === 'task' ? { assignment: (last?.assignment ?? 0) + raise } : {}),
    at, cause: { kind: found.cause[0], ref: found.cause[1].ref }, actor: input.actor,
    // What a person stated is said once, on the first step that rests on it.
    evidence: [...found.uses.map(evidenceOf), ...(steps.length === input.steps.length ? input.stated ?? [] : [])],
  };
}

export function advance(given) {
  const input = { ...given, releases: given.releases ?? [], seams: given.seams ?? SEAMS, actor: given.actor ?? { kind: 'engine' } };
  const nextState = input.kind === 'task' ? nextTask : nextRelease;
  const from = input.resumeAt ?? input.steps.at(-1)?.at ?? '';
  const all = [...new Set([...timesIn(input.facts), ...timesIn(input.releases)])].sort();
  const times = [...(from ? [from] : []), ...all.filter((t) => t > from)];
  let steps = [...input.steps];
  for (const time of times) {
    const view = viewAt(input.facts, time);
    for (;;) {
      const ctx = context(input, steps, time);
      const state = steps.at(-1)?.to ?? null;
      const found = nextState(state, view, ctx);
      if (!found) break;
      if (!allowed(input.kind, state, found.to, { before: ctx.before })) throw new Error(`a rule gave a move that is not in the table: ${state} to ${found.to}`);
      if (steps.length - input.steps.length >= MAX_STEPS) throw new Error(`more than ${MAX_STEPS} steps for one subject`);
      steps = [...steps, makeStep(input, steps, found)];
    }
  }
  return steps.slice(input.steps.length);
}

export const replay = (input) => advance({ ...input, steps: [] });

/** One text for one value, whatever the order of its keys and of its lists. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).sort().join()}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join()}}`;
  return JSON.stringify(value) ?? 'null';
}
export const sameContent = (a, b) => canonical(a) === canonical(b);

/** What a step says that the facts can say again. The marks of what a person stated are looked at in settle.mjs. */
const said = ({ subject, from, to, at, assignment, cause, evidence }) => ({ subject, from, to, at, assignment, cause, evidence: evidence.filter((e) => e.kind !== 'statement') });

/**
 * Whether the facts read now give the same step again, at the same place of the history: the same move
 * and time, and every entry of its evidence with its account, verdict and digests. A step that nobody can
 * derive again was forged, or its facts are gone from the platform. `actor` is not compared: which run
 * wrote a step, and with which version of the delivery file, is something only that run said.
 */
export function confirms(again, step) {
  const same = again[step.seq - 1];
  return Boolean(same) && sameContent(said(same), said(step));
}
