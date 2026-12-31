/**
 * `emberdoor delivery why <digest | commit | item | release> [--fetch]` (REQ-DELIV-054): how it got here.
 *
 * For each fact that a delivery should have behind it: the reference and the link of the platform that
 * holds it, or `missing`. The record states these facts and does not prove them, so each one says
 * where to ask: `platform` when a vendor holds it, `record-only` when nothing but the record does.
 *
 * Exit: 0 every fact is recorded; 1 one is missing, or nothing in the record matches; 2 no record here.
 */
import { RECORD_BRANCH } from './record-git.mjs';
import { openLedger } from './verify-ledger.mjs';
import { counting } from './history.mjs';
import { decisionsIn } from './decisions.mjs';
import { recordedIn } from './confirmations.mjs';
import { linkFor } from './links.mjs';
import { clean } from './text.mjs';

/** Facts that no platform holds: a receipt, a verdict of Emberdoor, a word given by hand or in the delivery file. */
const RECORD_ONLY = ['receipt', 'promotion', 'confirmation'];
const by = (kind, more = () => true) => (e) => e.kind === kind && more(e);
const passed = (more) => by('test', (e) => e.status === 'pass' && more(e));
const decidedIn = (env, word) => by('decision', (e) => e.status === word && e.environment === env);
const doneByHand = (env) => by('deployment', (e) => e.enforcement === 'manual' && e.environment === env);
const at = (env) => [
  [`seen in ${env}`, by('observation', (e) => e.environment === env)],
  [`tests in ${env}`, passed((e) => e.environment === env)],
];

/** The facts a subject should have behind it, for the environments this project has. */
function factsOf(kind, tenant) {
  const ids = (role) => tenant.environments.filter((e) => e.role === role).sort((a, b) => a.order - b.order).map((e) => e.id);
  if (kind === 'task') {
    return [
      ['item', by('item')], ['branch', by('branch')], ['change', by('change')], ['commit', by('commit')],
      ['build', by('candidate')], ['tests before the merge', passed((e) => !e.environment)], ['receipt', by('receipt')],
      ...ids('development').flatMap(at), ['merge', by('change', (e) => Boolean(e.commit))],
    ];
  }
  return [
    ['release', by('release')],
    ...ids('acceptance').flatMap((env) => [...at(env), [`acceptance in ${env}`, decidedIn(env, 'accepted')]]),
    ['promotion rule', by('promotion')],
    ...ids('production').flatMap((env) => [[`approval for ${env}`, (e) => decidedIn(env, 'approved')(e) || doneByHand(env)(e)], ...at(env)]),
  ];
}

function explain(kind, id, recorded, tenant, stepsOf) {
  const steps = counting(recorded);
  const words = decisionsIn(steps, tenant, stepsOf);
  const isByAuthor = (e) => words.find((w) => w.decision === (e.kind === 'deployment' ? 'deployed' : e.status) && w.environment === (e.environment ?? null) && w.account === (e.account ?? null))?.byAuthor ?? null;
  const all = steps.flatMap((s) => s.evidence.map((e) => ({ e, s })));
  // Only a task that git cannot judge has one, so nobody is told that it is missing.
  const said = steps.some(recordedIn) ? [['confirmation', by('confirmation')]] : [];
  const facts = [...factsOf(kind, tenant), ...said].map(([name, matches]) => {
    const hit = all.findLast(({ e }) => matches(e));
    if (!hit) return { fact: name, status: 'missing', ref: null, link: null, at: null, heldBy: null };
    const { kind: evidenceKind, ref, ...detail } = hit.e;
    const byHand = detail.enforcement === 'manual';
    return {
      fact: name, status: 'recorded', ref, link: linkFor(tenant, ref), at: hit.s.at,
      heldBy: byHand || RECORD_ONLY.includes(evidenceKind) ? 'record-only' : 'platform', step: hit.s.seq, detail: detail.enforcement ? { ...detail, byAuthor: isByAuthor(hit.e) } : detail,
    };
  });
  return { kind, id, state: steps.at(-1)?.to ?? null, facts };
}

const mentions = (steps, query) => steps.some((s) => s.evidence.some((e) => e.commit === query || e.digests?.some((d) => d.digest === query)));

export function why(ctx, { key, ...options }) {
  const base = { command: 'why', format: 1, tenant: null, query: clean(key), record: { branch: RECORD_BRANCH, tip: null, fetchedAt: null }, subjects: [], missing: 0 };
  const o = openLedger(ctx, options);
  if (o.problem) return { ...base, ...o.problem, verdict: 'could-not-measure' };
  const { task, release } = o.ledger.subjects;
  const report = { ...base, tenant: o.tenant.tenant, record: { branch: RECORD_BRANCH, tip: o.tip, fetchedAt: o.fetchedAt } };
  if (o.rewritten || o.ledger.problems.length) return { ...report, verdict: 'findings', exitCode: 1, reason: 'the record has problems, so it explains nothing: run emberdoor delivery verify-ledger' };

  const hit = (map) => [...map].filter(([id, s]) => id === key || mentions(s, key)).map(([id]) => id);
  const releases = hit(release);
  // A release explains itself with the tasks it carries: that is where the item and the commit are.
  const carried = releases.flatMap((id) => release.get(id)[0].evidence.filter((e) => e.kind === 'item').map((e) => e.ref.slice('item/'.length)));
  const tasks = [...new Set([...hit(task), ...carried])];
  const subjects = [
    ...releases.map((id) => explain('release', id, release.get(id), o.tenant, (item) => task.get(item))),
    ...tasks.map((id) => explain('task', id, task.get(id) ?? [], o.tenant)),
  ];
  if (!subjects.length) return { ...report, verdict: 'unknown', exitCode: 1, reason: 'nothing in this record matches' };
  const missing = subjects.flatMap((s) => s.facts).filter((f) => f.status === 'missing').length;
  return { ...report, subjects, missing, verdict: missing ? 'incomplete' : 'complete', exitCode: missing ? 1 : 0, reason: null };
}
