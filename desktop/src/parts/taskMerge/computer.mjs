/**
 * Merging the work of a task (screen E-23). What stands in the way is read from the platform and said. When nothing does, the
 * merge is prepared there and then through the one path for writing, so that all of it is on the page before the button: the
 * press sends that very preview, and a branch that has moved since is refused. Nothing is sent a second time by itself.
 *
 * After a merge that was sent, and after a look at one, the rest of the page is told to read again: its step, and the ways back.
 *
 * The step of the task is worked out here too, for the page and again at the press: the window only names a task and a commit.
 */
import { createGithubCalls } from '../../computer/tasks/github-calls.mjs';
import { lookAtMerge } from '../../computer/tasks/github-merge.mjs';
import { createMergeFiles } from '../../computer/tasks/merge-files.mjs';
import { ownWriter } from '../../computer/tasks/program.mjs';
import { createTaskWork } from '../../computer/tasks/task-work.mjs';
import { limited } from '../../core/limit.mjs';
import { plain, plainAll } from '../../core/plain.mjs';
import { pathsIn } from '../../core/tasks/github-write-paths.mjs';
import { whyNotMerge, whyNotYet } from '../../core/tasks/merge.mjs';

const SELDOM = { most: 20, within: 60_000 };
const MOST_FILES = 50;
const unread = (reason, detail = null) => ({ state: 'unread', reason, detail });

const isWhole = (one) => Number.isSafeInteger(one?.number) && typeof one.head?.sha === 'string' && typeof one.base?.ref === 'string' && typeof one.base.sha === 'string';

/** The one open pull request of the task's branch; else the newest one, when it was merged; or why there is neither. */
async function pullOfBranch(calls, paths, branch) {
  const answer = await calls.get(paths.pullsOf(branch));
  if (!answer.ok) return unread(answer.reason, answer.detail ?? null);
  if (!Array.isArray(answer.body) || !answer.body.every(isWhole)) return unread('unexpected-answer');
  const open = answer.body.filter(({ state }) => state === 'open');
  if (open.length > 1) return { state: 'many-pulls' };
  const [one] = open.length === 1 ? open : answer.body;
  if (!one || (open.length === 0 && !one.merged_at)) return { state: 'no-pull' };
  const { number, head, base, title } = one;
  return { state: open.length === 1 ? 'open' : 'merged', number, head: head.sha, base: base.ref, baseCommit: base.sha, title: String(title ?? '') };
}

/**
 * Why the commit on the platform is not the one whose result can be read on this computer, or null. `made` is the branch of the
 * task here. One that is not here, or that git cannot read, has a result that nobody read. These words are only of the panel.
 */
function whyNotRead(made, head) {
  if (made.state !== 'found') return { reason: 'not-allowed', detail: made.state === 'absent' ? 'not-read-here' : 'not-readable-here' };
  return made.commit === head ? null : { reason: 'changed', detail: 'moved-since-result' };
}

/** What is on the page about a pull request that is open: what stands in the way, or nothing. */
async function beforeMerge({ calls, files }, { paths, pull, task, id, made, folder }) {
  const change = { kind: 'merge', place: task.source.place, target: `pull/${pull.number}`, because: '', with: { head: pull.head, source: task.key, base: pull.base, method: 'merge' } };
  const found = await lookAtMerge(calls, paths, change);
  if (!found.ok) return { view: unread(found.reason, found.detail ?? null) };
  // The result is read from the branch of this computer: any other commit on the platform is code that nobody has read here.
  const blocker = whyNotRead(made, pull.head) ?? whyNotMerge({ change, task: id, ...found });
  const conflicting = blocker?.detail === 'merge-conflict' ? await files(folder, pull.baseCommit, pull.head) : null;
  const view = {
    state: 'read', number: pull.number, title: plain(pull.title), head: pull.head, source: task.key, base: plain(pull.base),
    targets: found.targets.branches.map((name) => plain(name)), mainBranch: plain(String(found.repository.default_branch ?? '')),
    deletes: found.repository.delete_branch_on_merge === true, blocker,
    conflicting: conflicting?.slice(0, MOST_FILES).map((file) => plain(file)) ?? null,
  };
  return { view, change: blocker ? null : change };
}

async function lookAt(tasks, used, folder, id) {
  const task = await tasks.store.read(id);
  if (!task) return { view: { state: 'gone' } };
  const { provider, place } = task.source;
  if (provider !== 'github') return { view: { state: 'not-github' } };
  const paths = pathsIn(place);
  const pull = await pullOfBranch(used.calls, paths, task.key);
  if (pull.state !== 'open' && pull.state !== 'merged') return { view: pull };
  const made = await used.work.read(folder, task.key);
  // Commits that came after the merge have no pull request of their own yet.
  if (pull.state === 'merged') {
    return { view: made.state === 'found' && made.commit !== pull.head ? { state: 'no-pull' } : { state: 'merged', number: pull.number, base: plain(pull.base), commit: pull.head } };
  }
  return beforeMerge(used, { paths, pull, task, id, made, folder });
}

/** The step of the task, from a reading of now. Null when it may be merged. */
async function notYetOf(tasks, id) {
  const facts = await tasks.facts.read(id, { fresh: true });
  const found = facts && whyNotYet(facts);
  if (!found) return facts ? null : { why: ['task.why.unread', {}], missing: [] };
  const [name, values] = found.why;
  return { why: [name, plainAll(values)], missing: found.missing };
}

/** The merge of this task whose end nobody knows, also from an earlier start of the app. */
async function heldOf(writes, id) {
  const { writes: open = [] } = await writes.open();
  return open.find((one) => one.task === id && one.kind === 'merge' && one.outcome === 'unknown')?.writeId ?? null;
}

/** The whole of what would be written, for the page; or why it cannot be prepared. */
async function preparedOf(writes, change, id) {
  const answer = await writes.prepare(change, { task: id });
  if (answer.state !== 'ready') return { preview: null, blocker: { reason: answer.reason, detail: answer.detail ?? null } };
  const { preview } = answer;
  const rows = preview.calls.flatMap(({ what, before, after, more = [] }) => [{ what, before: plain(before ?? ''), after: plain(after ?? '') }, ...more.map(({ name, value }) => ({ what: name, before: '', after: plain(value) }))]);
  return { preview: { id: preview.id, account: plain(preview.account), rows }, blocker: null };
}

function createMerging({ project, tasks, tell }, used) {
  /** What was last shown and may be merged: `{ folder, id, key, head, previewId }`. */
  let shown = null;

  async function read(folder, { id }) {
    shown = null;
    const task = String(id);
    const { view, change } = await lookAt(tasks, used, folder, task);
    if (view.state !== 'read' && view.state !== 'merged') return view;
    const held = await heldOf(tasks.writes, task);
    if (view.state === 'merged') return { ...view, held, preview: null };
    const notYet = await notYetOf(tasks, task);
    if (held || !change || notYet) return { ...view, held, notYet, preview: null };
    const made = await preparedOf(tasks.writes, change, task);
    if (made.preview) shown = { folder, id: task, key: change.with.source, head: change.with.head, previewId: made.preview.id };
    return { ...view, held, notYet, ...made };
  }

  async function merge(folder, { id, head }) {
    if (shown?.folder !== folder || shown.id !== id || shown.head !== head) return { outcome: 'stale' };
    const { previewId, key } = shown;
    shown = null;
    // Both may have changed while the page was there, and again while the question of the system is: an approval that was taken back, a new commit on this computer.
    // The facts are those of the open project, which can be another copy of the same repository by then: so it is looked at before and after them.
    const isOpen = () => project.folder() === folder;
    const stillAllowed = async () => isOpen() && !await notYetOf(tasks, id) && !whyNotRead(await used.work.read(folder, key), head) && isOpen();
    if (!await stillAllowed()) return { outcome: 'stale' };
    const result = await tasks.writes.send(previewId, { stillAllowed }).finally(() => tell('task'));
    const failed = result.calls?.find(({ outcome }) => outcome !== 'done');
    return { outcome: result.outcome, reason: failed?.reason ?? null, detail: failed?.detail ?? null, writeId: result.writeId };
  }

  async function look({ writeId }) {
    const result = await tasks.writes.look(String(writeId)).finally(() => tell('task'));
    return { outcome: result.outcome };
  }

  return { read: limited(read, SELDOM), merge, look };
}

export function commands(given, adapters = {}) {
  const { project } = given;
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
      return merging.look(request);
    },
  };
}
