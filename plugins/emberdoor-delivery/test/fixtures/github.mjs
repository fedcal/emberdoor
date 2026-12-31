/**
 * GitHub's answers, cut to the fields that matter and with made-up ids, in the shape read from the public
 * API on 2026-12-24. `github(edit)` gives the routes of a recording server for one small repository:
 *   item 11 open, nobody assigned, no change          item 12 assigned, change 21 open, one check failed
 *   item 13 closed, change 22 merged, in v2           item 14 closed as not planned
 *   item 15 open: a stranger's fork says it closes it release v2 (newest) and v1; two environments
 */
import { createHash } from 'node:crypto';

export const REPO = '/repos/acme/shop';
export const sha = (name) => createHash('sha1').update(name).digest('hex');
export const time = (day, hour = 8) => `2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00Z`;
const user = (id) => ({ id, login: `login-${id}`, email: 'person@example.org' });
export const issue = (number, more = {}) => ({ number, title: `Title of ${number}`, state: 'open', state_reason: null, created_at: time(1), updated_at: time(9), closed_at: null, assignees: [], labels: [], body: 'text', ...more });
export const pull = (number, more = {}) => ({
  number, title: `Change ${number}`, state: 'open', draft: false, created_at: time(3), updated_at: time(5), closed_at: null, merged_at: null, merge_commit_sha: sha(`test-merge-${number}`),
  head: { sha: sha(`head-${number}`), ref: `work/${number}`, repo: { full_name: 'acme/shop' } }, base: { ref: 'main' }, body: '', ...more,
});
export const check = (id, conclusion, more = {}) => ({ id, name: `check ${id}`, status: 'completed', conclusion, started_at: time(4), completed_at: time(4, 9), ...more });
const release = (tag, day) => ({ id: day, tag_name: tag, draft: false, prerelease: false, created_at: time(day), published_at: time(day), body: 'notes' });
const deployment = (id, environment, name, day) => ({ id, environment, sha: sha(name), ref: 'main', created_at: time(day), updated_at: time(day) });
const state = (id, s, day) => ({ id, state: s, created_at: time(day, 10) });
const ok = (json, headers) => ({ status: 200, json, headers });
const commit = (name, day) => ok({ sha: sha(name), tree: { sha: sha(`tree-${name}`) }, committer: { name: 'A Person', email: 'person@example.org', date: time(day) } });

export const DATA = () => ({
  repo: { full_name: 'acme/shop', private: true, default_branch: 'main' },
  issues: [
    issue(15), issue(14, { state: 'closed', state_reason: 'not_planned', closed_at: time(6) }),
    issue(13, { state: 'closed', state_reason: 'completed', closed_at: time(6), assignees: [user(901)] }),
    issue(12, { assignees: [user(902)] }), issue(11), { ...issue(21), pull_request: { url: 'x' } },
  ],
  pulls: [
    pull(23, { body: 'Closes #15', head: { sha: sha('head-23'), ref: 'main', repo: { full_name: 'stranger/shop' } } }),
    pull(22, { state: 'closed', body: 'Fixes #13 and closes other/repo#11', merged_at: time(6), closed_at: time(6), merge_commit_sha: sha('merge-22') }),
    pull(21, { body: 'Resolves: #12' }),
  ],
  timelines: {
    12: [{ event: 'assigned', created_at: time(2), assignee: user(902) }],
    13: [{ event: 'assigned', created_at: time(2), assignee: user(901) }, { event: 'closed', created_at: time(6), state_reason: 'completed' }],
    14: [{ event: 'closed', created_at: time(6), state_reason: 'not_planned' }],
  },
  checks: { 'head-21': [check(1, 'success'), check(2, 'failure'), check(3, 'skipped')], 'head-22': [check(4, 'success'), check(5, 'success')] },
  releases: [release('v2', 7), release('v1', 2)],
  environments: [
    { name: 'staging', protection_rules: [] },
    { name: 'live', can_admins_bypass: true, protection_rules: [{ type: 'required_reviewers', prevent_self_review: true, reviewers: [{ type: 'User', reviewer: user(903) }] }] },
  ],
  deployments: [deployment(502, 'staging', 'tag-v2', 7), deployment(501, 'live', 'tag-v1', 2)],
  statuses: { 502: [state(2, 'success', 7), state(1, 'in_progress', 7)], 501: [state(3, 'inactive', 7), state(2, 'success', 2)] },
});

/** One page of a list, as the platform cuts it. */
const page = (list, url) => { const q = new URL(url, 'http://x').searchParams; const size = Number(q.get('per_page') ?? 30); const n = Number(q.get('page') ?? 1); return list.slice((n - 1) * size, n * size); };

/** The routes of the server: a function of `METHOD /path`. `over` answers first, for the errors. */
export function github(edit = () => {}, over = () => null) {
  const d = DATA(); edit(d);
  return (key) => {
    const [method, url] = key.split(' ');
    const first = over(url, method);
    if (first) return first;
    if (method !== 'GET') return { status: 500, json: { message: 'a write reached the platform' } };
    const path = url.split('?')[0].slice(REPO.length);
    const lists = { '/issues': d.issues, '/pulls': d.pulls, '/releases': d.releases, '/deployments': d.deployments };
    if (path === '') return ok(d.repo);
    if (lists[path]) return ok(page(lists[path], url));
    if (path === '/environments') return ok({ total_count: d.environments.length, environments: page(d.environments, url) });
    const [, kind, id, rest] = /^\/([a-z]+)\/([^/]+)(?:\/(.*))?$/.exec(path) ?? [];
    if (kind === 'issues' && rest === 'timeline') return ok(page(d.timelines[id] ?? [], url));
    if (kind === 'issues') { const x = d.issues.find((i) => String(i.number) === id); return x ? ok(x) : undefined; }
    if (kind === 'pulls') { const x = d.pulls.find((i) => String(i.number) === id); return x ? ok(x) : undefined; }
    if (kind === 'releases') { const x = d.releases.find((i) => i.tag_name === rest?.slice(0) || `tags/${i.tag_name}` === `${id}/${rest}`); return x ? ok(x) : undefined; }
    if (kind === 'deployments') return ok(page(d.statuses[id] ?? [], url));
    if (kind === 'compare') return ok({ total_commits: 1, commits: [{ sha: sha('merge-22') }] });
    if (kind === 'branches') return ok({ name: id, protected: d.repo.default_branch === id });
    if (kind === 'git' && id === 'ref') return ok({ object: { type: 'tag', sha: sha(`object-${rest.slice(5, 7)}`) } });
    if (kind === 'git' && id === 'tags') return ok({ object: { type: 'commit', sha: sha(`tag-${['v1', 'v2'].find((v) => sha(`object-${v}`) === rest)}`) } });
    const named = (value) => d.pulls.some((p) => p.number > 1000 && p.head.sha === value) ? 'head-22' : ['head-21', 'head-22', 'head-23', 'tag-v1', 'tag-v2'].find((n) => sha(n) === value);
    if (kind === 'git' && id === 'commits') return named(rest) ? commit(named(rest), 4) : undefined;
    if (kind === 'commits' && rest === 'check-runs') { const c = d.checks[named(id)] ?? []; return ok({ total_count: c.length, check_runs: page(c, url) }); }
    if (kind === 'commits' && rest === 'status') return ok({ state: 'pending', total_count: 0, statuses: [] });
    return undefined;
  };
}
