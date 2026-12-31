/**
 * What a project needs on the platforms, from its delivery file and from what stands there now (REQ-DELIV-009). Pure. Node standard library only.
 *
 *   stepsOf({ tenant, seen, creates, platforms, facts, pipelines }) -> [{ id, state, what, reason, make }]
 *
 *   state   there               it stands on the platform
 *           to-do               `--apply` makes it
 *           by-hand             it is not there, and a person has to make it: `reason` says why
 *           to-look-at          no version can see it: a person looks. It leaves the exit code alone, as in `check`
 *           could-not-measure   it was asked, and nobody could say
 *   make    what the adapter gets, or null: { kind: 'environment' | 'label' | 'rule' | 'record', ... }
 *
 * `setup` makes what is missing and changes nothing that stands: a platform can take one new setting of an environment as all of its
 * settings, and then a rule that somebody made is gone. So nothing here removes a protection or widens who may do something; what would
 * need that is a step for a person. The same holds for a plan: only an adapter that saw that the plan offers it may say so.
 *
 * `seen` is { private, environments: { [id]: { status, reason, approval } }, branches: { main, record }: { status, reason, protected },
 * labels: [name] | null, record: { status, reason, tip }, offers: { approval, environment, record } }.
 */
import { needsApproval } from './approvals.mjs';
import { automations, pipelineOf } from './capabilities.mjs';
import { RECORD_BRANCH } from './record-git.mjs';
import { TENANT_FILE } from './tenant.mjs';

const step = (id, state, what, reason = null, make = null) => ({ id, state, what, reason, make: state === 'to-do' ? make : null });
const unknown = (id, what, read) => step(id, 'could-not-measure', what, read?.reason?.text ?? read?.reason ?? 'the platform was not asked');

/** Null when the plan is known to offer it, or the sentence that says what it needs. */
function planMissing(capability, { provider, seen, facts }) {
  const fact = facts.find((f) => f.provider === provider && f.capability === capability && f.offeredBy);
  if (!fact || seen.offers?.[capability] === true || (seen.private === false && fact.appliesTo === 'private')) return null;
  return `nobody could see that your plan offers it. ${fact.statement} (${fact.source}, read on ${fact.readOn})`;
}

/** What is missing: made by `--apply` when a version can, else a step for a person. */
function missing(id, what, make, capability, about) {
  const plan = capability.map((c) => planMissing(c, about)).find(Boolean);
  if (plan) return step(id, 'by-hand', what, plan);
  return about.creates ? step(id, 'to-do', what, null, make) : step(id, 'by-hand', what, `this version of Emberdoor creates nothing on ${about.name}`);
}

function environment(e, about) {
  const id = `environment:${e.id}`;
  const wanted = e.approval === 'platform';
  const accounts = (e.approvers ?? []).filter((a) => a.provider === about.provider).map((a) => a.accountId);
  const what = `the environment ${e.forgeEnvironment}${wanted ? `, which waits for the yes of ${accounts.join(', ') || 'a person'}` : ''}`;
  const read = about.seen.environments?.[e.id];
  if (read?.status === 'ok') {
    if (!wanted) return step(id, 'there', what);
    const actual = read.approval.reviewers.map((r) => `${r.kind} ${r.id}`).sort().join();
    if (!read.approval.enforced) return step(id, 'by-hand', what, 'it is there, and it waits for nobody. This command changes no environment that stands');
    return actual === accounts.map((a) => `account ${a}`).sort().join() ? step(id, 'there', what)
      : step(id, 'by-hand', what, 'it waits for other people than the approvers of the delivery file. Who may approve is for a person to decide');
  }
  if (read?.status !== 'not-found') return unknown(id, what, read);
  if (wanted && !accounts.length) return step(id, 'by-hand', what, `the delivery file names no approver with an account on ${about.name}`);
  // With one approver, a platform that lets nobody approve their own run would let nobody approve at all.
  const make = { kind: 'environment', name: e.forgeEnvironment, reviewers: wanted ? accounts : [], selfReview: accounts.length < 2, adminsBypass: false };
  return missing(id, what, make, ['environment', ...(wanted ? ['approval'] : [])], about);
}

function rule(id, branch, read, what, about) {
  if (read?.status === 'ok' && read.protected) return step(id, 'there', what, 'some rule protects the branch. Which one was not read');
  if (!['ok', 'not-found'].includes(read?.status)) return unknown(id, what, read);
  return missing(id, what, { kind: 'rule', branch, throughChange: branch !== RECORD_BRANCH }, ['record'], about);
}

function labels(t, about) {
  // Where the tracker is another platform, its states are steps of its own workflow, and no label.
  if (t.tracker?.provider !== about.provider) return [];
  return Object.keys(t.tracker.stateMap ?? {}).map((name) => {
    const what = `the label ${name}, which means ${t.tracker.stateMap[name]}`;
    if (!about.seen.labels) return unknown(`label:${name}`, what, { reason: 'the labels were not read' });
    return about.seen.labels.includes(name) ? step(`label:${name}`, 'there', what) : missing(`label:${name}`, what, { kind: 'label', name }, [], about);
  });
}

function record({ seen, creates }) {
  const what = `the branch ${RECORD_BRANCH}, which holds the record`;
  if (seen.record?.status !== 'ok') return unknown('record', what, seen.record);
  if (seen.record.tip) return step('record', 'there', what);
  return creates ? step('record', 'to-do', what, null, { kind: 'record' }) : step('record', 'to-look-at', what, 'the first command that writes the record makes it');
}

function pipeline(pipelines) {
  const what = 'the pipeline that runs the cycle';
  if (!pipelines) return step('pipeline', 'to-look-at', what, 'no version reads the pipelines of this platform');
  if (pipelines.read.length) return step('pipeline', 'there', what, `${pipelines.read.join(', ')}: emberdoor delivery check says what is wrong in it`);
  if (pipelines.notRead.length) return step('pipeline', 'could-not-measure', what, `${pipelines.notRead[0].file}: ${pipelines.notRead[0].detail}`);
  return step('pipeline', 'by-hand', what, 'emberdoor delivery pipeline --at <commit> prints one. It is code, and it gets rights: a person reads it and brings it in with a change');
}

/** What no adapter reads, and what would give a right: always for a person. */
const forPeople = (t, { platforms, provider }) => {
  const permission = platforms.forge[provider].recordPermission ?? null;
  return [
    step('permission:record', 'to-look-at', 'the right of the pipeline to write the record', permission ? `the job that writes it needs ${permission}. The printed pipeline asks for that in one job and in no other` : 'which right it needs on this platform is not known to this version'),
    step('rule:required-check', 'to-look-at', 'the check emberdoor/delivery, required for each change', 'only after the pipeline ran once: before that, a required check that nobody reports stops every change, also the one that brings the pipeline'),
    step('rule:delivery-file', 'to-look-at', `the yes of a person who approves production, for each change of ${TENANT_FILE}`, 'emberdoor delivery reconcile reads it, once a platform can be read'),
    ...automations(t, platforms).map((c) => step(c.id, 'to-look-at', c.state === 'missing' ? `the ${c.missing[0].split('.')[0]}: the delivery file names none` : c.notes.map((n) => n.text).join(' '), [c.reason, c.needs].filter(Boolean).map((m) => m.text).join('. Needs: ') || null)),
  ];
};

export function stepsOf({ tenant: t, seen, creates, platforms, facts, pipelines }) {
  const { provider, defaultBranch = 'main' } = t.forge;
  const about = { provider, name: platforms.forge[provider].name, seen, creates, facts, platforms };
  return [
    ...t.environments.filter((e) => e.forgeEnvironment || needsApproval(e)).map((e) => (e.forgeEnvironment ? environment(e, about)
      : step(`environment:${e.id}`, 'by-hand', `an environment on ${about.name} for ${e.id}`, 'the delivery file does not name it (forgeEnvironment)'))),
    ...labels(t, about),
    record(about),
    rule('rule:default-branch', defaultBranch, seen.branches?.main, `a rule on ${defaultBranch}: work reaches it only through a change that others can read, and nobody writes its history again`, about),
    rule('rule:record', RECORD_BRANCH, seen.branches?.record, `a rule on ${RECORD_BRANCH}: nobody writes its history again and nobody removes it`, about),
    pipelineOf(t, platforms) ? pipeline(pipelines) : step('pipeline', 'by-hand', 'a pipeline', 'the delivery file names none'),
    ...forPeople(t, about),
  ];
}
