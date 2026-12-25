/**
 * GitHub, read-only. The two calls `check --online` needs, and no other.
 *
 * Token: a fine-grained one limited to the repository, with "Metadata: read" and "Actions: read"
 * (https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens,
 * read 2026-12-24).
 */
export const BASE_URL = 'https://api.github.com';
export const headers = (token) => ({
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
  ...(token ? { authorization: `Bearer ${token}` } : {}),
});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const wrong = (what) => ({ status: 'could-not-measure', reason: `GitHub answered ${what} in a shape this version does not know` });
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

export function create({ tenant, client }) {
  const repo = tenant.forge.repository.split('/').map(encodeURIComponent).join('/');
  return {
    async readRepository() {
      const r = await client.request('repository.read', `/repos/${repo}`);
      if (r.status !== 'ok') return r;
      return isObject(r.data) && typeof r.data.private === 'boolean' ? { status: 'ok', private: r.data.private } : wrong('the repository');
    },
    async readEnvironment(name) {
      const r = await client.request('environment.read', `/repos/${repo}/environments/${encodeURIComponent(name)}`);
      if (r.status !== 'ok') return r;
      const approval = approvalOf(r.data);
      return approval ? { status: 'ok', approval } : wrong('an environment');
    },
  };
}
