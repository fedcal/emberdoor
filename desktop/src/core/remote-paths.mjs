/**
 * What may be asked of the platform, and which pages may be opened there: this file is the whole list. Everything is
 * a GET. The name of the repository has passed the pattern of delivery-file.mjs; a number and a commit are checked
 * before they get here (remote-facts.mjs); the name of an environment is written as a value.
 *
 * Paths and fields were checked on docs.github.com on 24 December 2026, version 2026-03-10, and each was called by hand:
 * rest/repos/repos, rest/releases/releases, rest/deployments/deployments, rest/deployments/statuses, rest/checks/runs,
 * rest/commits/statuses, rest/actions/workflow-runs. No run was waiting that day: the fields of a pending deployment,
 * `current_user_can_approve` among them, are from the documentation only.
 */
const HOST = 'github.com';
const VERSION = '2026-03-10';
export const PER_PAGE = 100;
/** How many waiting runs are looked at. */
export const LATEST = 10;
/** How many deployments of an environment are looked at. One more is asked for: when it comes, there are others. */
export const DEPLOYMENTS = 30;

/**
 * Whether two names are one for the platform, which does not tell upper from lower case in those of a repository or of an
 * environment. Asked for the deployments of `production` it answers with those of `Production`. Two that are null are the same.
 */
export const isSameName = (one, other) => (one ?? '').toLowerCase() === (other ?? '').toLowerCase();

/** `path` is the last word. Nothing here can add a field, a body or another method. */
export const argumentsFor = (path) => ['api', '--method', 'GET', '--hostname', HOST, '--include', '--header', 'Accept: application/vnd.github+json', '--header', `X-GitHub-Api-Version: ${VERSION}`, path];

export function pathsOf(repository) {
  const at = `repos/${repository}`;
  return Object.freeze({
    repository: at,
    release: `${at}/releases/latest`,
    tags: `${at}/tags?per_page=${PER_PAGE}`,
    waiting: `${at}/actions/runs?status=waiting&per_page=${LATEST}`,
    pending: (run) => `${at}/actions/runs/${run}/pending_deployments`,
    deployments: (name) => `${at}/deployments?environment=${encodeURIComponent(name)}&per_page=${DEPLOYMENTS + 1}`,
    statuses: (deployment) => `${at}/deployments/${deployment}/statuses?per_page=${PER_PAGE}`,
    checks: (commit) => `${at}/commits/${commit}/check-runs?per_page=${PER_PAGE}`,
    status: (commit) => `${at}/commits/${commit}/status?per_page=${PER_PAGE}`,
  });
}

/** The page behind an id that the window gives, `release` or `waiting.<id>`, for a reading that was shown. Null when there is none. */
export function pageOf(reading, id) {
  const site = `https://${HOST}/${reading.repository}`;
  if (id === 'release') {
    const version = reading.release?.version;
    const good = typeof version === 'string' && version.isWellFormed() && !['', '.', '..'].includes(version);
    return good ? `${site}/releases/tag/${encodeURIComponent(version)}` : null;
  }
  const item = reading.waiting?.items.find((one) => `waiting.${one.id}` === id);
  return item ? `${site}/actions/runs/${item.id.split('-')[0]}` : null;
}
