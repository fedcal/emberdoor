/**
 * `emberdoor delivery read [<item or release>] [--repository <owner/name>]`: what the platform shows now,
 * in the words of the cycle (REQ-DELIV-012, -013, -057). It writes nothing: no record, no check, no file.
 *
 * The states are computed as `reconcile` computes them, from the same neutral facts, and thrown away.
 * A platform that knows nothing of the cycle seldom shows all it asks for. So a state is given only when
 * the facts lead to it AND nothing later contradicts it: a merged change whose tests nobody can count is
 * not `in_verification`, and it is not `merged` either. Its state is null, with how far the facts reach
 * and what is missing. `not-known` is never `done`, and never `none`, which means asked and answered.
 *
 * Exit: 0 shown; 1 the platform does not have what was asked; 2 something was asked and not given.
 */
import { readTenant } from './tenant.mjs';
import { openReader } from './adapters/index.mjs';
import { replay } from './advance.mjs';
import { problemIn } from './facts.mjs';
import { STATES, waitsFor } from './states.mjs';
import { environmentLabel, stateLabel } from './labels.mjs';
import { linkFor } from './links.mjs';
import { utcSeconds } from './text.mjs';
import { loadPlatforms } from './data.mjs';
import { sentenceOf } from './messages.mjs';

const REPOSITORY = /^(?!\.\.?\/)[A-Za-z0-9._-]{1,100}\/(?!\.\.?$)[A-Za-z0-9._-]{1,100}$/;
const known = (fact, value, more = {}) => ({ fact, status: 'known', value, ref: null, link: null, at: null, reason: null, detail: null, ...more });
const none = (fact, reason = null) => ({ ...known(fact, null), status: 'none', reason });
const notKnown = (fact, reason) => ({ ...known(fact, null), status: 'not-known', reason });

const NO_COUNT = 'the platform says whether a check passed, not how many tests ran';
const NO_BUILD = 'the platform does not say which build, by digest, this is';
const CLOSER = 'not looked at closely: this run follows only the most recent ones. Ask for it by its key';

/** The state the facts lead to: the last step of the history computed again, in memory. */
function reach(kind, facts, tenant) {
  if (problemIn(kind, facts)) return null;
  return replay({ kind, id: facts.id, tenant: tenant ?? { tenant: 'none', components: [], environments: [] }, facts, releases: [] }).at(-1) ?? null;
}

/** How far the work visibly is, whatever the cycle could follow: { state, why } or null. */
function visible(t) {
  if (t.change?.merged) return { state: 'merged', why: 'its change is merged' };
  if (!t.open && !['not_planned', 'duplicate'].includes(t.closedAs)) return { state: 'delivered', why: 'its item is closed' };
  return t.change ? { state: 'in_development', why: 'a change is open' } : null;
}

function stateOfTask(t, tenant) {
  const no = (reason, reached = null) => ({ state: null, since: null, reached, reason });
  if (!t.changeKnown) return no('the changes were not given, so what happened to it is not known');
  if (!t.close) return no(CLOSER);
  if (!t.facts) return no(t.why);
  const last = reach('task', t.facts, tenant);
  if (!last) return no('the answer of the platform has not the expected shape');
  if (tenant?.taskRules && last.to === 'planned') return no('the project has tasks.json, so the task goes through an analysis first, and this version does not read it', last.to);
  const seen = visible(t);
  const behind = seen && (last.to === 'cancelled' || STATES.task.indexOf(last.to) < STATES.task.indexOf(seen.state));
  if (behind) return no(`${seen.why}, and the platform does not show what comes before: ${waitsFor('task', last.to)?.needs ?? 'the item is cancelled'}`, last.to);
  return { state: last.to, since: last.at, reached: last.to, reason: null };
}

function factsOfTask(t, snapshot, link) {
  const { change } = t;
  const item = known('item', t.open ? 'open' : `closed${t.closedAs ? ` as ${t.closedAs.replace(/_/g, ' ')}` : ''}`, { ref: `item/${t.key}`, at: t.open ? t.createdAt : t.closedAt });
  const holder = change?.merged ? snapshot.releases.filter((r) => r.added?.set?.has(change.merged.commit)).at(-1) : null;
  const out = [item, t.assignee ? known('assignee', `${t.assignee.provider} ${t.assignee.accountId}`, { detail: t.assignee }) : none('assignee')];
  if (!t.changeKnown) out.push(notKnown('change', t.changeReason));
  else out.push(change ? known('change', change.merged ? 'merged' : 'open', { ref: `change/${change.number}`, at: change.merged?.at ?? change.createdAt, detail: { commit: change.merged?.commit ?? change.head } }) : none('change', t.changeReason));
  if (change) {
    const c = t.checks;
    out.push(c?.count ? known('checks', Object.entries(c.count).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', '), { detail: c.count, reason: c.reason }) : notKnown('checks', c?.reason ?? CLOSER));
    out.push(notKnown('tests', NO_COUNT), notKnown('build', NO_BUILD));
  }
  if (change?.merged) out.push(holder ? known('release', holder.id, { ref: `release/${holder.id}`, at: holder.publishedAt }) : notKnown('release', 'none of the releases looked at is known to hold it'));
  return out.map((f) => ({ ...f, link: f.ref ? link(f.ref) : null }));
}

function itemsOf(r, snapshot) {
  if (!r.close) return notKnown('items', CLOSER);
  if (!r.added.set) return notKnown('items', r.added.reason);
  if (snapshot.changesReason) return notKnown('items', snapshot.changesReason);
  const keys = [...new Set(snapshot.changes.filter((c) => c.merged && r.added.set.has(c.merged.commit)).flatMap((c) => c.closes))].sort((a, b) => a - b);
  return keys.length ? known('items', keys.join(', '), { detail: keys }) : none('items', 'no merged change in it says which item it closes');
}

function stateOfRelease(r, items, tenant) {
  const no = (reason, reached = null) => ({ state: null, since: null, reached, reason });
  if (!r.newest) return no('a newer release exists, and the platform does not say what became of this one');
  if (!r.commit) return no('the commit of its tag was not given');
  if (!r.deployments) return no('the deployments were not given');
  const facts = { id: r.id, commit: r.commit, tree: r.tree, digests: [], previous: null, items: items.detail ?? [], at: r.publishedAt, ref: `release/${r.id}`, tests: [], deployments: [], observations: [], decisions: [], displaced: [], successors: [] };
  const last = reach('release', facts, tenant);
  if (!last) return no('the answer of the platform has not the expected shape');
  if (r.deployments.length) return no('its commit was deployed, and the platform does not say which build, nor who accepted it', last.to);
  return { state: last.to, since: last.at, reached: last.to, reason: null };
}

/** The project's environment for a name of the platform, or null: then its role is not known. */
const ours = (tenant, name) => tenant?.environments.find((e) => (e.forgeEnvironment ?? e.id) === name) ?? null;
const deployed = (tenant, d) => ({ environment: d.environment, id: ours(tenant, d.environment)?.id ?? null, status: d.status, at: d.at, ref: d.ref });

function releaseEntry(r, snapshot, tenant, link) {
  const items = itemsOf(r, snapshot);
  const where = r.deployments?.map((d) => deployed(tenant, d));
  const facts = [
    known('published', r.prerelease ? 'as a pre-release' : 'yes', { ref: `release/${r.id}`, at: r.publishedAt }),
    r.commit ? known('commit', r.commit, { ref: `commit/${r.commit}` }) : notKnown('commit', r.close ? 'the platform did not give it' : CLOSER),
    items, notKnown('build', NO_BUILD),
    !where ? notKnown('deployments', r.close ? 'the platform did not give them' : CLOSER) : where.length ? known('deployments', where.map((d) => `${d.environment}: ${d.status}`).join(', '), { detail: where }) : none('deployments', 'none of this commit among those read'),
    notKnown('approval', 'this version does not read who approved a deployment'),
  ].map((f) => ({ ...f, link: f.ref ? link(f.ref) : null }));
  return { id: r.id, ...stateOfRelease(r, items, tenant), facts };
}

function environmentEntry(e, snapshot, tenant) {
  const mine = ours(tenant, e.name);
  const d = e.deployment;
  return {
    name: e.name, id: mine?.id ?? null, role: mine?.role ?? null, label: mine ? environmentLabel(tenant, mine.id) : null, approval: e.approval,
    deployment: d ? { status: d.status, at: d.at, ref: d.ref, commit: d.commit, release: snapshot.releases.find((r) => r.commit === d.commit)?.id ?? null } : null,
    reason: e.reason, running: 'not-known',
  };
}

/** What the run is about: the file's repository, or the one that was named (then the file is not read). */
function target(ctx, repository) {
  if (repository !== undefined) return REPOSITORY.test(repository) ? { tenant: null, repository } : { reason: '--repository takes owner/name' };
  const { tenant, problems, unreadable } = readTenant(ctx.root, ctx.kernel);
  if (!tenant) return { reason: unreadable ? `${problems[0].text}. Give --repository owner/name to look at a repository without it` : `the delivery file has ${problems.length} problem(s): run emberdoor delivery check` };
  if (!tenant.forge?.repository || !REPOSITORY.test(tenant.forge.repository)) return { reason: 'the delivery file names no repository. Give --repository owner/name' };
  return { tenant, repository: tenant.forge.repository };
}

export async function read(ctx, { key = null, repository } = {}) {
  const base = { command: 'read', format: 1, tenant: null, source: null, tasks: [], releases: [], environments: [], gaps: [], calls: [] };
  const end = (verdict, exitCode, reason, more = {}) => ({ ...base, ...more, verdict, exitCode, reason });
  const about = target(ctx, repository);
  if (about.reason) return end('could-not-measure', 2, about.reason);
  const { tenant } = about;
  const opened = openReader(about, ctx);
  if (!opened.reader) return end(opened.status, 2, sentenceOf(opened.reason));

  const tracker = tenant?.tracker?.provider ?? opened.provider;
  const items = tracker === opened.provider;
  const snapshot = await opened.reader.read(key, { items });
  const view = { forge: { provider: opened.provider, repository: about.repository }, tracker: { provider: opened.provider } };
  const link = (ref) => linkFor(view, ref);
  const labelled = (kind) => (x) => ({ ...x, stateLabel: stateLabel(tenant, kind, x.state), waitsFor: x.state ? waitsFor(kind, x.state) : null });
  const gaps = items ? snapshot.gaps : [{ what: 'tasks', reason: `the items of this project are in ${loadPlatforms().tracker[tracker].name}, which this version cannot read`, failed: false }, ...snapshot.gaps];
  const report = {
    tenant: tenant?.tenant ?? null, gaps, calls: opened.client.log(),
    source: { provider: opened.provider, repository: about.repository, through: opened.through, private: snapshot.private, readAt: utcSeconds(ctx.now?.()) },
    tasks: snapshot.tasks.map((t) => ({ id: t.key, title: t.title, ...stateOfTask(t, tenant), facts: factsOfTask(t, snapshot, link) })).map(labelled('task')),
    releases: snapshot.releases.filter((r) => key === null || r.id === key).map((r) => releaseEntry(r, snapshot, tenant, link)).map(labelled('release')),
    environments: (snapshot.environments ?? []).map((e) => environmentEntry(e, snapshot, tenant)),
  };
  if (snapshot.problem) return end('could-not-measure', 2, snapshot.problem, report);
  if (gaps.some((g) => g.failed)) return end('could-not-measure', 2, 'a part that was asked was not given: see the gaps', report);
  if (snapshot.absent) return end('unknown', 1, 'the repository has no item and no release with this key', report);
  return end('shown', 0, null, report);
}
