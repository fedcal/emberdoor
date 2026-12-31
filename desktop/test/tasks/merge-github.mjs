/**
 * The GitHub of the tests of a merge: one repository with one pull request. A test changes what it holds. `sent` has what
 * reached the platform. `onRead(path)` is called before a reading answers: it is what somebody else does in the meantime.
 */
export const PLACE = 'example/orders';
export const TASK = `github:${PLACE}#70`;
export const HEAD = 'c'.repeat(40);
export const NEW_HEAD = 'd'.repeat(40);
export const ME = Object.freeze({ accountId: '583231', name: 'octocat' });
export const MERGE = Object.freeze({ kind: 'merge', place: PLACE, target: 'pull/118', with: Object.freeze({ head: HEAD, source: '70-export', base: 'develop', method: 'merge' }), because: '' });

const DELIVERY = Object.freeze({ schema: 'tenant.v2', branches: { development: 'develop', mergeInto: ['rilascio-1.6', 'develop', 'main'] } });

export function createMergeGithub({ now = () => new Date('2026-12-25T10:00:00Z') } = {}) {
  const s = {
    repository: { full_name: PLACE, default_branch: 'main', archived: false, permissions: { push: true }, allow_merge_commit: true },
    pull: { number: 118, state: 'open', draft: false, merged: false, merged_by: null, mergeable: true, mergeable_state: 'clean', updated_at: '2026-12-20T00:00:00Z', head: { ref: '70-export', sha: HEAD, repo: { full_name: PLACE } }, base: { ref: 'develop' } },
    delivery: DELIVERY,
    runs: [{ status: 'completed', conclusion: 'success' }],
    statuses: [],
    /** `lost`: the merge arrives and no answer comes back. */
    goes: 'done',
    onRead: () => {},
    sent: [],
  };
  const ok = (body) => ({ code: 200, body });
  function merge(body) {
    s.sent.push(['PUT', body]);
    if (body.sha !== s.pull.head.sha) return { code: 409, body: {} };
    s.pull = { ...s.pull, state: 'closed', merged: true, merged_by: { id: Number(ME.accountId) }, updated_at: now().toISOString() };
    return ok({ merged: true });
  }
  function answer(method, path, body) {
    const at = `repos/${PLACE}`;
    if (method === 'PUT' && path === `${at}/pulls/118/merge`) return merge(body);
    if (method !== 'GET') { s.sent.push([method, body]); return { code: 422, body: {} }; }
    s.onRead(path);
    if (path === 'user') return ok({ id: Number(ME.accountId), login: ME.name });
    if (path === at) return ok(s.repository);
    if (path === `${at}/pulls/118`) return ok(s.pull);
    // The list of the pull requests of the branch, open and closed, the newest first.
    if (path.startsWith(`${at}/pulls?`)) return ok(s.pulls ?? [{ ...s.pull, title: 'Export', base: { ...s.pull.base, sha: 'a'.repeat(40) }, merged_at: s.pull.merged ? s.pull.updated_at : null }]);
    if (path === `${at}/contents/.foundry/delivery.json` && s.delivery) return ok({ type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(s.delivery)).toString('base64') });
    if (path.startsWith(`${at}/commits/`) && path.includes('/check-runs')) return ok({ total_count: s.runs.length, check_runs: s.runs });
    if (path.startsWith(`${at}/commits/`) && path.includes('/status')) return ok({ total_count: s.statuses.length, statuses: s.statuses });
    return { code: 404, body: {} };
  }
  s.startProgram = async (file, args, { input = '' }) => {
    const [method, path] = [args[args.indexOf('--method') + 1], args.at(-1)];
    const { code, body } = answer(method, path, input === '' ? null : JSON.parse(input));
    if (method === 'PUT' && s.goes === 'lost') return { code: null, stdout: '', stderr: '', reason: 'timeout', program: 9 };
    return { code: code < 400 ? 0 : 1, stdout: `HTTP/2.0 ${code} X\r\nDate: ${now().toUTCString()}\r\n\r\n${JSON.stringify(body)}`, stderr: '', reason: null, program: 9 };
  };
  return s;
}
