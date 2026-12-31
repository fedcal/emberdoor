/**
 * GitHub, read-only. The calls `check --online` needs, and no other.
 *
 * Token: a fine-grained one limited to the repository, with "Metadata: read" and "Actions: read"
 * (https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens,
 * read 2026-12-24). Whether the call for the branch needs "Contents: read" too was not verified: without the right the platform
 * refuses, and the answer is could-not-measure.
 */
import { say } from '../messages.mjs';

export const BASE_URL = 'https://api.github.com';
export const PUBLIC_HOST = 'github.com';

/**
 * Whether a value has the form of a GitHub credential, by its prefix
 * (https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/about-authentication-to-github,
 * read 2026-12-24).
 */
export const isCredential = (value) => /^(gh[pous]_|github_pat_)[A-Za-z0-9_.-]+$/.test(value);

export const headers = (token) => ({
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
  ...(token ? { authorization: `Bearer ${token}` } : {}),
});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const platform = 'GitHub';
const unusable = (code, values) => ({ status: 'could-not-measure', reason: say(code, { platform, ...values }) });
const same = (answered, asked) => typeof answered === 'string' && answered.toLowerCase() === asked.toLowerCase();
const account = (v) => (Number.isSafeInteger(v) && v > 0 ? String(v) : null);

/** The neutral approval of one environment, or null when the answer cannot be read. */
export function approvalOf(data) {
  // The list of rules is optional in the documented answer, the name is not: without it this is
  // some other object, and "no rules" would be a guess.
  if (!isObject(data) || typeof data.name !== 'string') return null;
  if (!(data.protection_rules === undefined || Array.isArray(data.protection_rules))) return null;
  const rules = data.protection_rules ?? [];
  if (!rules.every((r) => isObject(r) && typeof r.type === 'string')) return null;
  const adminsBypass = typeof data.can_admins_bypass === 'boolean' ? data.can_admins_bypass : null;
  const rule = rules.find((r) => r.type === 'required_reviewers');
  if (!rule) return { enforced: false, reviewers: [], selfReviewPrevented: null, adminsBypass };
  if (!Array.isArray(rule.reviewers)) return null;
  const reviewers = rule.reviewers.map((r) => ({ kind: r?.type === 'Team' ? 'team' : r?.type === 'User' ? 'account' : null, id: account(r?.reviewer?.id) }));
  if (reviewers.some((r) => !r.kind || !r.id)) return null;
  return {
    enforced: reviewers.length > 0, reviewers, adminsBypass,
    selfReviewPrevented: typeof rule.prevent_self_review === 'boolean' ? rule.prevent_self_review : null,
  };
}

/**
 * Which refs may deploy: { any, tags, branches }, `branches` being whether any may, or null when the answer does not say. The rule is compared with the ref of the run, which is
 * `refs/tags/<tag>` for a published release (https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments
 * and .../events-that-trigger-workflows, read 2026-12-31). `null` lets every ref deploy; protected branches alone let no tag
 * (https://docs.github.com/en/rest/deployments/environments, read 2026-12-31).
 */
async function refsOf(client, at, policy) {
  if (policy === null) return { any: true, tags: [], branches: true };
  if (!isObject(policy)) return null;
  if (policy.custom_branch_policies !== true) return policy.protected_branches === true ? { any: false, tags: [], branches: true } : null;
  const r = await client.request('environment.read', `${at}/deployment-branch-policies?per_page=100`);
  const list = r.status === 'ok' ? r.data?.branch_policies : null;
  if (!Array.isArray(list) || list.length !== r.data.total_count || !list.every((p) => typeof p?.name === 'string' && ['branch', 'tag'].includes(p.type))) return null;
  return { any: false, tags: list.filter((p) => p.type === 'tag').map((p) => p.name), branches: list.some((p) => p.type === 'branch') };
}

export function create({ tenant, client }) {
  const repo = tenant.forge.repository.split('/').map(encodeURIComponent).join('/');
  return {
    async readRepository() {
      const r = await client.request('repository.read', `/repos/${repo}`);
      if (r.status !== 'ok') return r;
      if (!isObject(r.data) || typeof r.data.private !== 'boolean') return unusable('answer-shape');
      if (!same(r.data.full_name, tenant.forge.repository)) return unusable('answer-about-another', { asked: tenant.forge.repository });
      return { status: 'ok', private: r.data.private };
    },
    /** Whether any rule protects the branch. The answer says `protected`; which rules there are is not read. */
    async readBranch(name) {
      const r = await client.request('repository.read', `/repos/${repo}/branches/${encodeURIComponent(name)}`);
      if (r.status !== 'ok') return r;
      if (!isObject(r.data) || typeof r.data.protected !== 'boolean') return unusable('answer-shape');
      return r.data.name === name ? { status: 'ok', protected: r.data.protected } : unusable('answer-about-another', { asked: name });
    },
    async readEnvironment(name) {
      const at = `/repos/${repo}/environments/${encodeURIComponent(name)}`;
      const r = await client.request('environment.read', at);
      if (r.status !== 'ok') return r;
      const approval = approvalOf(r.data);
      if (!approval) return unusable('answer-shape');
      return same(r.data.name, name) ? { status: 'ok', approval, refs: await refsOf(client, at, r.data.deployment_branch_policy) } : unusable('answer-about-another', { asked: name });
    },
  };
}
