/**
 * The merge of a pull request on GitHub, as a `PlatformWriter` (interface 2.2). It goes through the same send and reading
 * back as every write on GitHub (github-write.mjs), and every reason to refuse is in the plan, which the app runs again
 * after the yes. The request carries the commit that was looked at, so GitHub itself refuses when the branch has moved.
 *
 * `lookAtMerge(calls, paths, change)` is what the page reads too: `{ ok, repository, pull, targets, checks }`.
 * The reading of one pull request and its merge: docs.github.com, rest/pulls/pulls, read on 25 December 2026; **not called by hand**.
 */
import { FORMER, PRODUCT } from '../../core/identity.mjs';
import { checksOf } from '../../core/remote-facts.mjs';
import { isMergeChange, pullOf, targetsOf, whyNotMerge } from '../../core/tasks/merge.mjs';
import { createWriter } from './github-write.mjs';

const ODD = Object.freeze({ ok: false, reason: 'unexpected-answer' });
const FOLDERS = Object.freeze([PRODUCT.folder, FORMER.folder]);

async function pullAt({ calls, paths }, number) {
  const answer = await calls.get(paths.pull(number));
  if (!answer.ok) return answer;
  const { body } = answer;
  const isWhole = typeof body?.merged === 'boolean' && ['open', 'closed'].includes(body.state) && typeof body.head?.sha === 'string' && typeof body.base?.ref === 'string' && !Number.isNaN(Date.parse(body.updated_at));
  return isWhole ? { ok: true, pull: body } : ODD;
}

/** The delivery file as the main branch of the platform has it: `{ ok, text }`, with null when there is none. */
async function deliveryAt({ calls, paths }) {
  for (const folder of FOLDERS) {
    const answer = await calls.get(paths.file(folder, 'delivery.json'));
    if (!answer.ok && !answer.missing) return answer;
    if (!answer.ok) continue;
    const { type, encoding, content } = Object(answer.body);
    return type === 'file' && encoding === 'base64' && typeof content === 'string' ? { ok: true, text: Buffer.from(content, 'base64').toString('utf8') } : ODD;
  }
  return { ok: true, text: null };
}

async function checksAt({ calls, paths }, commit) {
  const answers = await Promise.all([calls.get(paths.checks(commit)), calls.get(paths.status(commit))]);
  return checksOf(...answers.map((answer) => (answer.ok ? { state: 'read', body: answer.body } : { state: 'unreadable', body: null })));
}

export async function lookAtMerge(calls, paths, change) {
  const at = { calls, paths };
  const answer = await calls.get(paths.repository);
  if (!answer.ok) return answer;
  const { body: repository } = answer;
  if (String(repository?.full_name).toLowerCase() !== change.place.toLowerCase()) return { ok: false, reason: 'changed', detail: 'moved' };
  if (repository.archived === true) return { ok: false, reason: 'not-allowed', detail: 'archived' };
  const [found, file] = [await pullAt(at, pullOf(change.target)), await deliveryAt(at)];
  if (!found.ok) return found;
  if (!file.ok) return file;
  const checks = await checksAt(at, found.pull.head.sha);
  return { ok: true, repository, pull: found.pull, targets: targetsOf(file.text, repository.default_branch), checks };
}

async function plan(at) {
  const found = await lookAtMerge(at.calls, at.paths, at.change);
  if (!found.ok) return found;
  const wrong = whyNotMerge({ change: at.change, task: at.task, ...found });
  if (wrong) return { ok: false, ...wrong };
  const { head, source, base, method } = at.change.with;
  const more = Object.entries({ commit: head, base, source, way: method }).map(([name, value]) => ({ name, value }));
  return { ok: true, calls: [{ what: 'merge', before: 'open', after: 'merged', more }] };
}

/** `open` and `merged` only of the very commit and branches of the change: everything else is another thing. */
function valueOf({ head, source, base }, pull) {
  const isSame = pull.head.sha === head && pull.head.ref === source && pull.base.ref === base;
  if (pull.merged) return isSame ? 'merged' : 'merged-otherwise';
  return pull.state === 'open' && !isSame ? 'changed' : pull.state;
}

const merge = {
  async read(at) {
    const found = await pullAt(at, at.number);
    if (!found.ok) return found;
    const { pull } = found;
    return { ok: true, value: valueOf(at.change.with, pull), changedAt: pull.updated_at, ...(pull.merged ? { by: String(pull.merged_by?.id ?? '') } : {}) };
  },
  send: (at, now, started) => at.calls.send('PUT', at.paths.pullMerge(at.number), { sha: at.change.with.head, merge_method: at.change.with.method }, started),
};

/** `startProgram`, `now` and `wait` are for the tests. */
export const createGithubMerge = (given, tests = {}) => createWriter(given, {
  kinds: Object.freeze(['merge']), things: Object.freeze({ merge }), isChange: isMergeChange, plan, numberOf: pullOf,
}, tests);
