/**
 * What a platform enforces only on some plans, and the provider's page that says so.
 *
 * Plans and prices belong to the provider and change: no price is written here, only the page, and
 * the day it was read. The words are in src/locales, as `limit.<id>.needs` and `limit.<id>.without`.
 */
const GITHUB = 'https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments';

export const PLATFORM_LIMITS = Object.freeze([
  { id: 'github-reviewers', platform: 'GitHub', page: GITHUB, read: '2026-12-24' },
  { id: 'github-secrets', platform: 'GitHub', page: GITHUB, read: '2026-12-24' },
  { id: 'gitlab-approvals', platform: 'GitLab', page: 'https://docs.gitlab.com/ci/environments/deployment_approvals/', read: '2026-12-24' },
  { id: 'azure-approvals', platform: 'Azure DevOps', page: 'https://learn.microsoft.com/en-us/azure/devops/pipelines/process/approvals', read: '2026-12-24' },
].map(Object.freeze));

/** The page of one limit, or null. The window gives an id, never an address. */
export const pageOf = (id) => PLATFORM_LIMITS.find((limit) => limit.id === id)?.page ?? null;
