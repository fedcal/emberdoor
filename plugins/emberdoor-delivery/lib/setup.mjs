/**
 * `emberdoor delivery setup --plan` and `--apply`: make a repository ready from the delivery file (REQ-DELIV-009). Node standard library only.
 *
 * `--plan` reads what stands and lists what is missing. Its client can only read, and nothing is written, here or on the platform.
 *
 * `--apply` makes the steps that the plan calls `to-do`, after a yes, and reads the platform again: what counts as made is what the platform
 * then shows, and not that it answered. Run again, it finds nothing to do. It takes the delivery file of the default branch and no other,
 * because the file says who may approve production, and a change under review does not decide that. It refuses to run in a pipeline: there,
 * Emberdoor writes its record and its check only (REQ-DELIV-013).
 *
 * No version ships an adapter that can make something on a real platform, so there `--apply` answers exit 2 and does nothing.
 *
 * Exit: 0 nothing is missing that a program can see, 1 something is missing or it was refused, 2 something could not be read or made.
 */
import { isDeepStrictEqual } from 'node:util';
import { openSetup } from './adapters/index.mjs';
import { loadPlanFacts, loadPlatforms } from './data.mjs';
import { createGit } from './git.mjs';
import { sentenceOf } from './messages.mjs';
import { pipelineFiles } from './pipeline-files.mjs';
import { fileOfFormat } from './record-format.mjs';
import { RECORD_BRANCH, openRecord } from './record-git.mjs';
import { repositoryOf } from './repository.mjs';
import { stepsOf } from './setup-steps.mjs';
import { saysYes } from './spend.mjs';
import { readTenant } from './tenant.mjs';
import { tenantOfRemote } from './tenant-in-git.mjs';
import { SHOWN_MAX, clean, utcSeconds, whole } from './text.mjs';

const EXIT = { complete: 0, missing: 1, refused: 1, 'could-not-measure': 2 };
const REPORT = { command: 'setup', format: 1, mode: null, platform: null, steps: [], made: [], calls: [] };
const end = (more, verdict, reason = null) => ({ ...REPORT, ...more, verdict, exitCode: EXIT[verdict], reason });
const GONE = 'this clone saw a record that the remote does not have any more: run emberdoor delivery verify-ledger, and make no new one over it';

/** The record as the remote has it now. It writes nothing, also not in this clone. */
function recordNow(record) {
  const state = record.remoteState();
  return state.status === 'ok' && !state.tip && record.lastSeen().tip ? { status: 'could-not-measure', reason: GONE } : state;
}

/** What stands on the platform, in the words of lib/setup-steps.mjs. What was not read keeps its reason. */
async function look(tenant, { adapter, reason }, record) {
  const names = tenant.environments.filter((e) => e.forgeEnvironment);
  const all = async (ask) => Object.fromEntries(await names.reduce(async (list, e) => [...await list, [e.id, await ask(e)]], []));
  const none = async (why) => { const unread = { status: 'could-not-measure', reason: why }; return { private: null, environments: await all(() => unread), branches: { main: unread, record: unread }, labels: null, offers: {}, record: recordNow(record) }; };
  if (!adapter) return none(reason);
  const repository = await adapter.readRepository();
  if (repository.status !== 'ok') return none(repository.reason ?? 'the platform shows no such repository to this credential');
  const [labels, offers] = [await adapter.readLabels?.(), await adapter.readOffers?.()];
  return {
    private: repository.private,
    environments: await all((e) => adapter.readEnvironment(e.forgeEnvironment)),
    branches: { main: await adapter.readBranch(tenant.forge.defaultBranch ?? 'main'), record: await adapter.readBranch(RECORD_BRANCH) },
    labels: labels?.status === 'ok' ? labels.names : null, offers: offers?.status === 'ok' ? offers.offers : {}, record: recordNow(record),
  };
}

const textOf = (reason) => sentenceOf(reason) ?? 'the platform did not make it';

/** The first commit of the record: the format, and no step. */
function startRecord(record, now) {
  const pushed = record.push(record.commit(null, [fileOfFormat()]));
  if (pushed === 'pushed') { record.refresh(now); return { status: 'ok' }; }
  return { status: 'could-not-measure', reason: pushed === 'denied' ? `the remote refused the push to ${RECORD_BRANCH}` : 'the remote did not say that the push arrived' };
}

/** Null when it may start, or why not. What it would make is shown in every case. */
async function asked(ctx, steps, name, yes) {
  const lines = steps.map((s) => whole(`${s.id}: ${s.what}`));
  if (lines.includes(null)) return `nothing was made: one step has more than ${SHOWN_MAX} characters, so nobody can be shown all of it before a yes`;
  ctx.tell([`This makes ${steps.length} thing(s) on ${name}, with your credential:`, ...lines.map((l) => `  ${l}`)].join('\n'));
  if (yes) return null;
  if (!ctx.person.interactive) return 'nothing was made: nobody is there to say yes. When a person said it already, write --yes';
  return saysYes(await ctx.person.ask('Make them? Write yes: ')) ? null : 'nothing was made: the answer was not yes';
}

const shown = (steps) => steps.map(({ id, state, what, reason }) => ({ id, state, what, reason }));
function verdictOf(steps) {
  if (steps.some((s) => ['to-do', 'by-hand'].includes(s.state))) return 'missing';
  return steps.some((s) => s.state === 'could-not-measure') ? 'could-not-measure' : 'complete';
}

/** Why the file of this folder may not be applied, or null. */
function otherFile(tenant, { record, here, kernel }) {
  const from = tenantOfRemote(record, here, kernel);
  if (from.outcome !== 'ok') return { verdict: 'could-not-measure', reason: from.reason };
  return isDeepStrictEqual(from.tenant, tenant) ? null : { verdict: 'refused', reason: `${from.file} here is not the one of the default branch. It says who may approve production: bring the change in first, then apply` };
}

export async function setup(ctx, { plan = false, apply = false, yes = false, remote }) {
  if (plan === apply) return end({}, 'could-not-measure', 'say one of the two: --plan lists what is missing, --apply makes it');
  const base = { mode: apply ? 'apply' : 'plan' };
  const { tenant, problems } = readTenant(ctx.root, ctx.kernel);
  if (!tenant) return end(base, 'could-not-measure', `the delivery file cannot be used: ${problems[0].text}`);
  if (apply && ctx.env.CI) return end(base, 'refused', 'this is a pipeline: there, Emberdoor writes its record and its check, and nothing else');
  const platforms = loadPlatforms();
  const here = repositoryOf(tenant.forge, platforms);
  if (!here) return end(base, 'could-not-measure', 'the delivery file names no repository on a code platform (forge)');
  const { name } = platforms.forge[tenant.forge.provider];
  const record = openRecord({ git: createGit({ root: ctx.root, kernel: ctx.kernel, env: ctx.env, spawn: ctx.spawn }), remote, repository: here });
  const opened = openSetup(tenant, ctx, { apply });
  const given = { tenant, creates: opened.creates, platforms, facts: loadPlanFacts(), pipelines: pipelineFiles(ctx.root, tenant, ctx.kernel) };
  const planNow = async () => stepsOf({ ...given, seen: await look(tenant, opened, record) });
  const steps = await planNow();
  const report = (more = {}) => ({ ...base, platform: name, steps: shown(steps), calls: opened.client?.log() ?? [], ...more });
  if (!apply) return end(report(), verdictOf(steps), opened.adapter ? null : textOf(opened.reason));
  if (!opened.creates) return end(report(), 'could-not-measure', `this version of Emberdoor creates nothing on ${name}: nothing was done`);
  if (!opened.adapter) return end(report(), 'could-not-measure', textOf(opened.reason));

  const todo = steps.filter((s) => s.state === 'to-do');
  if (!todo.length) return end(report(), verdictOf(steps));
  const other = otherFile(tenant, { record, here, kernel: ctx.kernel });
  if (other) return end(report(), other.verdict, other.reason);
  const no = await asked(ctx, todo, name, yes);
  if (no) return end(report(), 'refused', no);
  const answers = new Map();
  for (const s of todo) answers.set(s.id, s.make.kind === 'record' ? startRecord(record, utcSeconds(ctx.now?.())) : await opened.adapter.create(s.make));
  // What the platform shows now, and not what it answered: a write whose answer was lost may have arrived.
  const after = (await planNow()).map((s) => (answers.has(s.id) && s.state === 'to-do'
    ? { ...s, state: 'could-not-measure', reason: answers.get(s.id).status === 'ok' ? 'the platform took it, and does not show it yet: run this again' : textOf(answers.get(s.id).reason) } : s));
  const made = after.filter((s) => answers.has(s.id) && s.state === 'there').map((s) => s.id);
  return end(report({ steps: shown(after), made }), verdictOf(after));
}

const GROUPS = [['to-do', 'To make, with --apply'], ['by-hand', 'For a person to make'], ['could-not-measure', 'Not known'], ['to-look-at', 'For a person to look at: no version can see it'], ['there', 'Already there']];
const VERDICTS = { complete: 'Nothing is missing that a program can see', missing: 'Something is missing', refused: 'Refused', 'could-not-measure': 'Could not measure' };
export function renderSetup(r) {
  const lines = (state) => r.steps.filter((s) => s.state === state).flatMap((s) => [`  ${clean(s.id)}: ${clean(s.what, 600)}`, ...(s.reason ? [`      ${clean(s.reason, 600)}`] : [])]);
  return [
    ...(r.made.length ? [`Made on ${clean(r.platform)}: ${r.made.map((id) => clean(id)).join(', ')}`] : []),
    ...GROUPS.flatMap(([state, title]) => { const of = lines(state); return of.length ? [title, ...of] : []; }),
    ...(r.mode === 'plan' ? ['Nothing was written.'] : []),
    `${VERDICTS[r.verdict]}${r.reason ? `: ${clean(r.reason, 600)}` : ''} (exit ${r.exitCode})`,
  ].join('\n');
}
