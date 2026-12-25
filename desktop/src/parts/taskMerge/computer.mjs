/**
 * Merging the work of a task (screen E-23). What stands in the way is read from the platform and said; the merge is prepared
 * from the commit and the branches that were shown, so a branch that has moved since is refused, and it goes through the one
 * path for writing, with the whole preview and the dialog of the system. Nothing is sent a second time by itself.
 */
import { createGithubCalls } from '../../computer/tasks/github-calls.mjs';
import { lookAtMerge } from '../../computer/tasks/github-merge.mjs';
import { createMergeFiles } from '../../computer/tasks/merge-files.mjs';
import { ownWriter } from '../../computer/tasks/program.mjs';
import { createTaskWork } from '../../computer/tasks/task-work.mjs';
import { limited } from '../../core/limit.mjs';
import { plain } from '../../core/plain.mjs';
import { pathsIn } from '../../core/tasks/github-write-paths.mjs';
import { methodOf, whyNotMerge } from '../../core/tasks/merge.mjs';

const SELDOM = { most: 20, within: 60_000 };
const MOST_FILES = 50;

/** The one open pull request of the task's branch, or why there is not exactly one. */
async function pullOfBranch(calls, paths, branch) {
  const answer = await calls.get(paths.pullsOf(branch));
  if (!answer.ok) return { state: 'unread', reason: answer.reason, detail: answer.detail ?? null };
  if (!Array.isArray(answer.body)) return { state: 'unread', reason: 'unexpected-answer', detail: null };
  if (answer.body.length !== 1) return { state: answer.body.length === 0 ? 'no-pull' : 'many-pulls' };
  const [{ number, head, base, title }] = answer.body;
  const isWhole = Number.isSafeInteger(number) && typeof head?.sha === 'string' && typeof base?.ref === 'string' && typeof base.sha === 'string';
  return isWhole ? { state: 'found', number, head: head.sha, base: base.ref, baseCommit: base.sha, title: String(title ?? '') } : { state: 'unread', reason: 'unexpected-answer', detail: null };
}

async function lookAt({ tasks }, { calls, work, files }, folder, id) {
  const task = await tasks.store.read(id);
  if (!task) return { view: { state: 'gone' } };
  const { provider, place } = task.source;
  if (provider !== 'github') return { view: { state: 'not-github' } };
  const paths = pathsIn(place);
  const pull = await pullOfBranch(calls, paths, task.key);
  if (pull.state !== 'found') return { view: pull };
  const given = { kind: 'merge', place, target: `pull/${pull.number}`, because: '', with: { head: pull.head, source: task.key, base: pull.base, method: 'merge' } };
  const found = await lookAtMerge(calls, paths, given);
  if (!found.ok) return { view: { state: 'unread', reason: found.reason, detail: found.detail ?? null } };
  const change = { ...given, with: { ...given.with, method: methodOf(found.repository) ?? 'merge' } };
  const made = await work.read(folder, task.key);
  // The result that was read is of this computer's commit: another one on the platform is code that nobody has read.
  const moved = made.state === 'found' && made.commit !== pull.head;
  const blocker = moved ? { reason: 'changed', detail: 'moved-since-result' } : whyNotMerge({ change, task: id, ...found });
  const conflicting = blocker?.detail === 'merge-conflict' ? await files(folder, pull.baseCommit, pull.head) : null;
  const view = {
    state: 'read', number: pull.number, title: plain(pull.title), head: pull.head, source: task.key, base: plain(pull.base), method: change.with.method,
    targets: found.targets.branches.map((name) => plain(name)), mainBranch: plain(String(found.repository.default_branch ?? '')),
    deletes: found.repository.delete_branch_on_merge === true, read: made.state === 'found', blocker,
    conflicting: conflicting?.slice(0, MOST_FILES).map((file) => plain(file)) ?? null,
  };
  return { view, change: blocker ? null : change };
}

function createMerging(given, used) {
  /** What was last shown and may be merged: `{ folder, id, change }`. */
  let shown = null;

  async function read(folder, { id }) {
    shown = null;
    const { view, change } = await lookAt(given, used, folder, String(id));
    shown = change ? { folder, id: String(id), change } : null;
    return view;
  }

  async function merge(folder, { id, head }) {
    if (shown?.folder !== folder || shown.id !== id || shown.change.with.head !== head) return { outcome: 'stale' };
    const { change } = shown;
    shown = null;
    const { writes } = given.tasks;
    const prepared = await writes.prepare(change, { task: id });
    if (prepared.state !== 'ready') return { outcome: 'refused', reason: prepared.reason, detail: prepared.detail ?? null, ...(prepared.writeId ? { writeId: prepared.writeId } : {}) };
    const result = await writes.send(prepared.preview.id);
    const failed = result.calls?.find(({ outcome }) => outcome !== 'done');
    return { outcome: result.outcome, reason: failed?.reason ?? null, detail: failed?.detail ?? null, writeId: result.writeId };
  }

  return { read: limited(read, SELDOM), merge };
}

export function commands(given, adapters = {}) {
  const { project, tasks } = given;
  const merging = createMerging(given, {
    calls: adapters.calls ?? createGithubCalls({ gh: ownWriter('gh', given), now: () => new Date() }),
    work: adapters.work ?? createTaskWork(given),
    files: adapters.files ?? createMergeFiles(given),
  });
  const merge = async (request) => merging.merge(project.seen(request), request);
  return {
    'taskMerge.read': async (request) => merging.read(project.seen(request), request),
    'taskMerge.merge': project.changing ? project.changing(merge) : merge,
    'taskMerge.look': async (request) => {
      project.seen(request);
      const result = await tasks.writes.look(String(request.writeId));
      return { outcome: result.outcome };
    },
  };
}
