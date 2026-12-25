/**
 * A stand-in for `gh`: it answers with what the platform would, for an invented project, and keeps what it was asked.
 * The answers have the fields that the real ones had on 24 December 2026, and only those that the app reads.
 */
import { createRemote } from '../src/computer/remote.mjs';

const sha = (letter) => letter.repeat(40);
export const REPOSITORY = 'acme/room-booking';
export const NOW = '2026-12-24T18:00:00.000Z';
export const FACTS = Object.freeze({
  repository: REPOSITORY,
  environments: [{ id: 'sviluppo', remoteName: 'sviluppo' }, { id: 'collaudo', remoteName: 'Collaudo clienti' }, { id: 'produzione', remoteName: 'production' }],
});

export const deployment = (id, environment, letter, at) => ({ id, sha: sha(letter), ref: 'main', environment, created_at: at });
export const status = (id, state, at) => ({ id, state, created_at: at });
export const check = (conclusion, state = 'completed') => ({ status: state, conclusion });
export const checks = (...runs) => ({ total_count: runs.length, check_runs: runs });
export const statuses = (...states) => ({ state: 'pending', total_count: states.length, statuses: states.map((state) => ({ state })) });

const AT = `repos/${REPOSITORY}`;
export const PATHS = Object.freeze({
  repository: AT,
  release: `${AT}/releases/latest`,
  tags: `${AT}/tags?per_page=100`,
  waiting: `${AT}/actions/runs?status=waiting&per_page=10`,
  pending: (run) => `${AT}/actions/runs/${run}/pending_deployments`,
  deployments: (name) => `${AT}/deployments?environment=${encodeURIComponent(name)}&per_page=31`,
  statuses: (id) => `${AT}/deployments/${id}/statuses?per_page=100`,
  checks: (letter) => `${AT}/commits/${sha(letter)}/check-runs?per_page=100`,
  status: (letter) => `${AT}/commits/${sha(letter)}/status?per_page=100`,
});

/** What the platform says of the invented project. The reading of it is test/remote.fixture.json. */
export const ANSWERS = Object.freeze({
  [PATHS.repository]: { full_name: REPOSITORY },
  [PATHS.release]: { tag_name: 'v1.4.0', published_at: '2026-12-20T10:00:00Z', draft: false, prerelease: false },
  [PATHS.tags]: [{ name: 'v1.5.0', commit: { sha: sha('b') } }, { name: 'v1.4.0', commit: { sha: sha('a') } }],
  [PATHS.waiting]: { total_count: 1, workflow_runs: [{ id: 701, head_sha: sha('b'), run_started_at: '2026-12-24T08:00:00Z' }] },
  [PATHS.pending(701)]: [{ environment: { id: 31, name: 'production' }, wait_timer: 0, current_user_can_approve: true, reviewers: [{ type: 'User', reviewer: { login: 'bianca' } }] }],
  // The older one is first: no order is promised.
  [PATHS.deployments('sviluppo')]: [deployment(11, 'sviluppo', 'c', '2026-12-23T09:00:00Z'), deployment(12, 'sviluppo', 'd', '2026-12-24T09:00:00Z')],
  [PATHS.statuses(11)]: [status(1, 'in_progress', '2026-12-23T09:01:00Z'), status(2, 'success', '2026-12-23T09:05:00Z')],
  [PATHS.statuses(12)]: [status(4, 'failure', '2026-12-24T09:05:00Z'), status(3, 'in_progress', '2026-12-24T09:01:00Z')],
  [PATHS.deployments('Collaudo clienti')]: [],
  [PATHS.deployments('production')]: [deployment(21, 'production', 'a', '2026-12-20T11:00:00Z')],
  [PATHS.statuses(21)]: [status(5, 'success', '2026-12-20T11:05:00Z')],
  [PATHS.checks('c')]: checks(check('success'), check('failure'), check('skipped')),
  [PATHS.status('c')]: statuses(),
  [PATHS.checks('a')]: checks(check('success'), check('success')),
  [PATHS.status('a')]: statuses('success'),
});

/** As `gh api --include` prints an answer: the line of the status, the headers, an empty line, the body. */
export const printed = (code, body, headers = {}) => ({
  code: code < 300 ? 0 : 1, reason: null, stderr: code < 300 ? '' : `gh: refused (HTTP ${code})`,
  stdout: [`HTTP/2.0 ${code} Something`, ...Object.entries({ 'X-Ratelimit-Remaining': '4990', ...headers }).map(([name, value]) => `${name}: ${value}`), '', typeof body === 'string' ? body : JSON.stringify(body)].join('\r\n'),
});
/** How a program ends without an answer of the platform. */
export const ended = (code, reason = null) => ({ code, reason, stdout: '', stderr: 'gho_planted' });
export const pathOf = (args) => args.at(-1);

/** `changes` replaces some answers: a body, or `(options) => ended`. `took` is how long each call takes. */
export function platform({ changes = {}, programs = ['gh'], system = 'linux', env = {}, took = 0 } = {}) {
  const answers = { ...ANSWERS, ...changes };
  const started = [];
  let time = 0;
  let going = 0;
  let most = 0;
  const run = async (file, args, options) => {
    started.push({ file, args, ...options });
    going += 1;
    most = Math.max(most, going);
    await new Promise((resolve) => { setImmediate(resolve); });
    going -= 1;
    time += took;
    const answer = answers[pathOf(args)];
    if (typeof answer === 'function') return answer(options);
    return answer === undefined ? printed(404, { message: 'Not Found' }) : printed(200, answer);
  };
  const describe = async () => ({
    env: { HOME: '/h', PATH: '/a' }, searchPath: '/a', platform: system, home: '/h', run,
    files: { isFile: async (file) => programs.map((name) => (system === 'win32' ? `\\a\\${name}` : `/a/${name}`)).includes(file) },
  });
  const remote = createRemote({ describe, env, now: () => new Date(NOW), clock: () => time });
  return { started, asked: () => started.map(({ args }) => pathOf(args)), most: () => most, read: (facts = FACTS, signal = undefined) => remote.read({ ...facts, signal }) };
}
