/**
 * The team of the open task: read from the analysis and from `team.json`, judged by the program of the plugin, and changed
 * only by what the person presses. A change is a commit on the branch of the analysis on this computer; sending it is the
 * step of the analysis. It also tells the engine what `team.json` says, so a worker is moved only by a written choice.
 */
import { createTeamFile } from '../../computer/engine/team-file.mjs';
import { giveTeamReader } from '../../computer/engine/team-of.mjs';
import { createTeamProgram } from '../../computer/engine/team-program.mjs';
import { createAnalysisBranch } from '../../computer/tasks/analysis-branch.mjs';
import { createGithubRead } from '../../computer/tasks/github-read.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { atOf, changesOf, choiceFile, choiceFor, nextChanges, viewOf } from '../../core/engine/team.mjs';
import { limited } from '../../core/limit.mjs';
import { plainAll } from '../../core/plain.mjs';
import { touchesIn } from '../../core/tasks/analysis.mjs';

const SELDOM = { most: 30, within: 60_000 };
const ACTS = ['remove', 'add', 'stand-in', 'no-stand-in', 'reset', 'confirm'];

/** `{ view, saved, commit, digest }`, or a view alone when there is nothing to judge. */
function createLook({ branch, file, ask }) {
  return async function look({ folder, task }) {
    const found = await branch.read(folder, task.key);
    if (found.state !== 'found') {
      if (!['absent', 'no-repository'].includes(found.state)) throw new CommandError('team-not-read');
      return { view: { state: 'no-analysis' } };
    }
    const saved = await file.read(folder, task.key);
    const answer = await ask(folder, { ask: 'proposal', facts: { touches: touchesIn(found.text).touches }, choice: choiceFor(saved) });
    return { view: plainAll(viewOf({ answer, saved, analysis: found.document })), saved, commit: found.commit, digest: found.document };
  };
}

/** The account on the forge, for a task of any platform, as for an approval; null when nobody can be asked. */
function createAccount({ delivery, githubRead }) {
  return async (folder) => {
    const { state, repository } = await delivery.read(folder);
    if (state !== 'found' || !repository) return null;
    const read = await githubRead.abilities(repository);
    return read.state === 'ok' ? read.value.account : null;
  };
}

/** One press, written as one commit. */
function createChange({ look, file, meOf, tell, now }) {
  return async function change({ folder, task }, { act, agent = null, kind = null }) {
    if (!ACTS.includes(act)) throw new CommandError('team-not-read');
    const seen = await look({ folder, task });
    if (!seen.saved) return { outcome: 'refused', reason: 'no-analysis' };
    const me = await meOf(folder).catch(() => null);
    if (!me?.accountId) return { outcome: 'refused', reason: 'no-account' };
    const author = await file.author(folder);
    if (!author) return { outcome: 'refused', reason: 'no-author' };
    const at = atOf(now());
    const stamp = { by: { provider: me.provider, accountId: me.accountId }, at };
    const changes = nextChanges(changesOf(seen.saved.saved), { act, agent, kind }, stamp);
    const made = await file.write(folder, {
      key: task.key, choice: choiceFile(task.key, seen.digest, changes), seen: seen.commit, author, at,
      message: `Team of ${task.key}: ${act}${agent ? ` ${agent}` : ''}`,
    });
    if (!made.ok) return { outcome: 'refused', reason: made.detail };
    tell('task');
    return { outcome: 'saved' };
  };
}

/** What the engine is told: the changes, null when nobody chose, and a failure when nobody can say. */
function createReader({ project, file }) {
  return async (task) => {
    const folder = project.folder();
    if (!folder) throw new CommandError('no-project');
    const { state, saved } = await file.read(folder, task.key);
    if (state === 'unreadable') throw new CommandError('team-not-read');
    return state === 'absent' ? null : changesOf(saved);
  };
}

export function commands(given, adapters = {}) {
  const { project, tasks, tell } = given;
  const branch = adapters.branch ?? createAnalysisBranch(given);
  const file = adapters.file ?? createTeamFile(given);
  const ask = adapters.ask ?? createTeamProgram({ describe: (about) => given.workbench.describe(about) });
  const look = createLook({ branch, file, ask });
  const change = createChange({ look, file, meOf: createAccount({ delivery: adapters.delivery ?? given.delivery, githubRead: adapters.githubRead ?? createGithubRead(given) }), tell, now: adapters.now ?? (() => new Date()) });
  giveTeamReader(createReader({ project, file }));

  const about = (act) => async (request) => {
    const folder = project.seen(request);
    const task = await tasks.store.read(request.id);
    if (!task) throw new CommandError('task-gone');
    project.seen(request);
    return act({ folder, task }, request);
  };

  return {
    'team.read': about(async (one) => (await look(one)).view),
    'team.change': project.changing(limited(about(change), SELDOM)),
  };
}
