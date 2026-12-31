/**
 * The approval of one environment: what the delivery file states, then what the platform's own rule
 * says (REQ-DELIV-006). Only a rule that was read is `enforced`; no answer is never turned into one.
 */
import { PERSON, cap } from './capability.mjs';
import { approversOf } from './decisions.mjs';
import { say } from './messages.mjs';

/** Acceptance and production always have one; another environment when the file gives it one. */
export const needsApproval = (e) => e.role === 'acceptance' || e.role === 'production' || e.approval !== undefined;

const planOf = (facts, provider) => {
  const f = facts.find((x) => x.provider === provider && x.capability === 'approval' && x.offeredBy);
  return f ? { id: f.id, offeredBy: f.offeredBy, statement: f.statement, source: f.source, readOn: f.readOn } : null;
};

/** What is known of the approval, and a note when the file lists nobody who may give it. A note is no finding. */
export function approval(t, env, seen) {
  const part = known(t, env, seen);
  return approversOf(env).length ? part : { ...part, notes: [...part.notes, say('nobody-may-approve')] };
}

function known(t, env, { facts, online, name }) {
  const id = `approval:${env.id}`;
  const stated = env.approval ?? 'manual';
  const base = { role: env.role, label: env.label ?? null };
  const plan = planOf(facts, t.forge?.provider);
  const byTicket = stated === 'ticket' ? [say('approval-by-ticket')] : [];
  const manual = (extra = {}) => cap(id, 'manual', PERSON, { ...base, plan, notes: [...byTicket, say('anyone-can-deploy')], ...extra });

  if (!online) return stated === 'platform' ? cap(id, 'configured', name, { ...base, plan, notes: [say('approval-stated-only')] }) : manual();
  const read = online.environments[env.id];
  if (!['ok', 'not-found'].includes(read?.status)) {
    return cap(id, 'could-not-measure', name, { ...base, plan, reason: read?.reason ?? say('environment-not-named'), notes: [say('approval-not-read')] });
  }
  const offered = online.private === true ? plan : null;
  const broken = stated === 'platform';
  if (read.status === 'not-found') {
    return manual({ finding: broken, plan: offered, notes: [say('environment-not-on-platform', { platform: name.name, environment: env.forgeEnvironment }), ...byTicket, say('anyone-can-deploy')] });
  }
  const asked = say('approval-asked', { platform: name.name, repository: t.forge.repository, environment: env.forgeEnvironment });
  const refs = refsNotes(read.refs ?? null, { platform: name.name, environment: env.forgeEnvironment });
  if (!read.approval.enforced) {
    return manual({
      finding: broken, plan: offered,
      notes: [...byTicket, say('anyone-can-deploy'), ...(broken ? [say('no-required-reviewer')] : []), ...(online.private === false ? [say('public-can-add-reviewer')] : []), asked, ...refs],
    });
  }
  return cap(id, 'enforced', name, { ...base, notes: [asked, say('only-named-jobs-wait'), ...enforcedNotes(t, env, read.approval), ...refs] });
}

/** Which branches and tags may deploy there. Whether that suits the project is a question of its own: `releaseRef`. */
function refsNotes(refs, about) {
  if (!refs) return [say('refs-not-read', about)];
  if (refs.any) return [say('refs-any', about)];
  return refs.tags.length ? [say('refs-tags', { ...about, tags: refs.tags })] : [];
}

/**
 * Whether a release can reach acceptance or production at all: its deployment has the ref of a tag or of a branch, and the rule of the
 * environment has to name that kind. Only the project knows which it is (`delivery.releasesFrom` in config.json): the pipeline that Emberdoor
 * prints starts from a tag, and one of the project's own that starts from a branch is as good. [] when no answer is needed. A value that
 * is neither is never taken for no answer: whoever wrote it believes that the question is settled.
 */
const RELEASES_FROM = ['tag', 'branch'];
export function releaseRef(env, { online, name, releasesFrom }) {
  if (!['acceptance', 'production'].includes(env.role)) return [];
  const about = { platform: name.name, environment: env.forgeEnvironment };
  const part = (state, more) => [cap(`release-ref:${env.id}`, state, name, { role: env.role, label: env.label ?? null, ...more })];
  if (releasesFrom !== null && !RELEASES_FROM.includes(releasesFrom)) return part('could-not-measure', { reason: say('releases-from-value', { accepted: RELEASES_FROM }) });
  const refs = online?.environments[env.id]?.refs;
  if (!refs || refs.any) return [];
  if (releasesFrom === 'tag') return refs.tags.length ? part('configured') : part('partial', { finding: true, notes: [say('refs-no-tag', about)] });
  if (releasesFrom === 'branch') return refs.branches ? part('configured') : part('partial', { finding: true, notes: [say('refs-no-branch', about)] });
  return refs.tags.length ? [] : part('could-not-measure', { reason: say('releases-from-unknown', about) });
}

/** What an enforced approval still lets through, and where the file and the platform disagree. */
function enforcedNotes(t, env, rule) {
  const expected = (env.approvers ?? []).filter((p) => p.provider === t.forge.provider).map((p) => p.accountId);
  const actual = rule.reviewers.filter((r) => r.kind === 'account').map((r) => r.id);
  const only = (a, b) => a.filter((x) => !b.includes(x));
  return [
    env.approval === 'manual' && say('file-says-manual'),
    rule.selfReviewPrevented === false && say('self-approval'),
    rule.adminsBypass === true && say('admins-bypass'),
    rule.adminsBypass === null && say('admins-bypass-unknown'),
    rule.reviewers.some((r) => r.kind === 'team') && say('team-reviewer'),
    only(expected, actual).length > 0 && say('approver-not-on-platform', { accounts: only(expected, actual) }),
    only(actual, expected).length > 0 && say('reviewer-not-in-file', { accounts: only(actual, expected) }),
  ].filter(Boolean);
}
