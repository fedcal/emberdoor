/**
 * The team of the open task: read from the analysis and from the team file, judged by the program of the plugin, and changed
 * only by what the person presses, and only while the task is assigned. A change is a commit on the branch of the analysis on
 * this computer; sending it is the step of the analysis. `team.read` gives `seen`, the version that is shown, and a press that does
 * not bring that back is refused: nobody agrees to what they were not shown. It also tells the engine who is in the team, so a worker is moved only by a
 * written choice that the program takes, and it looks at that file again when the choice is a line in the history of the task.
 */
import { createTeamFile } from '../../computer/engine/team-file.mjs';
import { giveTeamReader } from '../../computer/engine/team-of.mjs';
import { createTeamProgram } from '../../computer/engine/team-program.mjs';
import { createAnalysisBranch } from '../../computer/tasks/analysis-branch.mjs';
import { createGithubRead } from '../../computer/tasks/github-read.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { atOf, changesOf, choiceFile, choiceFor, choicesOf, isChoice, membersOf, MOST_CHANGES, nextChanges, stageOf, viewOf } from '../../core/engine/team.mjs';
import { limited } from '../../core/limit.mjs';
import { plainAll } from '../../core/plain.mjs';
import { touchesIn } from '../../core/tasks/analysis.mjs';
import { stepOf } from '../../core/tasks/step-of.mjs';

const SELDOM = { most: 30, within: 60_000 };
const ACTS = ['remove', 'add', 'stand-in', 'no-stand-in', 'reset', 'confirm'];
const refused = (reason) => ({ outcome: 'refused', reason });

/** Where the task is, whether its team may be changed now, and which account the person has on its platform, when that is known. */
function createStage({ tasks }) {
  return async (task) => {
    const facts = await tasks.facts.read(task.id);
    if (!facts) throw new CommandError('task-gone');
    return { stage: stageOf(stepOf(facts), facts.unread, facts.run), me: facts.me ?? null };
  };
}

/** Who writes an analysis, asked of the plugin: null when it cannot say, which does not hide the rest of the page. */
const analysisTeamOf = (ask, folder) => ask(folder, { ask: 'analysis-team', depth: 'full' })
  .then(({ agents }) => plainAll(agents.map(({ id, available }) => ({ id, available }))), () => null);

/** What the analysis touches, and the program of the plugin asked about a choice for it. */
function judgeOf(ask, folder, analysis) {
  const facts = { touches: touchesIn(analysis.text).touches };
  return { facts, judge: (choice) => ask(folder, { ask: 'proposal', facts, choice }) };
}

/**
 * `{ view }` alone when there is nothing to judge, or all that a change needs. `mark` is what the team of a page comes from: whoever
 * has the same one already gets `{ isSame }`, and no program is started.
 */
function createLook({ file, ask, stageFor }) {
  return async function look({ folder, task }, had = null) {
    const { stage, me } = await stageFor(task);
    const { analysis = null, ...saved } = stage === 'before' ? {} : await file.read(folder, task.key);
    const choices = choicesOf(changesOf(saved.saved), { task, me });
    const mark = JSON.stringify([stage, saved.tip ?? null, analysis?.document ?? null, choices]);
    if (mark === had) return { view: { isSame: true } };
    const shown = { stage, mark, analysisTeam: await analysisTeamOf(ask, folder) };
    if (!analysis) return { view: { ...shown, state: stage === 'before' ? 'before' : 'no-analysis' } };
    const { facts, judge } = judgeOf(ask, folder, analysis);
    const answer = await judge(choiceFor(saved));
    const seen = { tip: saved.tip, analysis: analysis.document };
    const view = { ...viewOf({ answer, saved, analysis: analysis.document, ...facts }), choices };
    return { view: { ...plainAll(view), ...shown, seen }, saved, answer, judge, seen };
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

/** The choice as it would be saved, or why it cannot be: the program of the plugin has the last word on every name. */
async function choiceAfter(there, task, what, stamp) {
  const { proposal } = there.answer;
  if (!isChoice(proposal, what)) return { reason: 'not-allowed' };
  const changes = nextChanges(changesOf(there.saved.saved), what, stamp, { team: proposal.team, reader: proposal.standIn.reader });
  if (changes.length > MOST_CHANGES) return { reason: 'too-many' };
  const choice = choiceFile(task.key, there.seen.analysis, changes);
  const { change } = await there.judge(choice);
  return change?.state === 'refused' ? { reason: 'not-allowed' } : { choice };
}

/** Whether the person had this version on the page: the commit of the branch, and the analysis that the team comes from. */
const isWhatWasShown = (shown, { tip, analysis }) => shown?.tip === tip && shown?.analysis === analysis;

/** What is asked before a file that is not a choice about this task gives its place to the proposal. */
const overQuestion = ({ fault, otherTask }) => ({
  title: ['confirm.team.reset.title'], button: ['confirm.team.reset.button'],
  lines: [fault === 'other-task' ? ['confirm.team.reset.other', { task: otherTask }] : [`confirm.team.reset.${fault === 'newer' ? 'newer' : 'unreadable'}`], ['confirm.team.reset.kept']],
});

/** Why this version of the team is not changed, or null. A file that cannot be read gives its place only to the proposal. */
function whyNot(there, { act, seen }) {
  if (there.view.stage !== 'assigned') return 'not-assigned';
  if (!there.saved) return 'no-analysis';
  if (there.saved.fault === 'no-file') return 'team-file-no-file';
  if (there.saved.state === 'unreadable' && act !== 'reset') return 'team-file-not-read';
  return isWhatWasShown(seen, there.seen) ? null : 'branch-moved';
}

/** One press, written as one commit after the version that was on the page, and never after another one. */
function createChange({ look, branch, file, meOf, tasks, project, tell, now, askToConfirm }) {
  return async function change({ folder, task }, request) {
    const { act, agent = null, kind = null } = request;
    if (!ACTS.includes(act)) throw new CommandError('team-not-read');
    const there = await look({ folder, task });
    const why = whyNot(there, request);
    if (why) return refused(why);
    const me = await meOf(folder).catch(() => null);
    if (!me?.accountId) return refused('no-account');
    const author = await branch.author(folder);
    if (!author) return refused('no-author');
    const at = atOf(now());
    const by = { provider: me.provider, accountId: me.accountId };
    const { choice, reason } = await choiceAfter(there, task, { act, agent, kind }, { by, at });
    if (reason) return refused(reason);
    if (there.saved.state === 'unreadable') {
      if (!await askToConfirm(overQuestion(there.saved))) return { outcome: 'cancelled' };
      const since = whyNot(await look({ folder, task }), request);
      if (since) return refused(since);
    }
    // The person may have opened another project while all this was read.
    project.seen(request);
    const made = await file.write(folder, {
      key: task.key, choice, seen: there.saved.commit, tip: there.saved.tip, author, at,
      message: `Team of ${task.key}: ${act}${agent ? ` ${agent}` : ''}`,
    });
    if (!made.ok) return refused(made.detail);
    // On the branch it is written already, so a history that takes no line does not make it a failure: it is said.
    const isInHistory = await tasks.history.add(task.id, { what: 'team', id: `team:${made.commit}`, act, agent, kind, by, commit: made.commit }).then(() => true, () => false);
    tell('task');
    return { outcome: 'saved', ...(isInHistory ? {} : { isInHistory }) };
  };
}

/**
 * What the engine is told: the team as the program of the plugin answers it (`membersOf`), or null when nobody chose. It fails
 * when nobody can say, when the program cannot be asked, and when it refuses the choice. A file that was here and is gone is
 * asked about too, because who stays is then the team as proposed. Without a file no program starts: every task of a list asks.
 */
function createReader({ project, file, ask }) {
  const chosen = new Set();
  return async (task) => {
    const folder = project.folder();
    if (!folder) throw new CommandError('no-project');
    const { analysis, ...saved } = await file.read(folder, task.key);
    const one = JSON.stringify([folder, task.id]);
    if (saved.state === 'absent' && !chosen.has(one)) return null;
    if (!analysis || saved.state === 'unreadable') throw new CommandError('team-not-read');
    chosen.add(one);
    const members = membersOf(await judgeOf(ask, folder, analysis).judge(choiceFor(saved)), saved.saved);
    if (!members) throw new CommandError('team-not-allowed');
    return members;
  };
}

export function commands(given, adapters = {}) {
  const { project, tasks, tell } = given;
  const branch = adapters.branch ?? createAnalysisBranch(given);
  const file = adapters.file ?? createTeamFile(given);
  const ask = adapters.ask ?? createTeamProgram({ describe: (about) => given.workbench.describe(about) });
  const look = createLook({ file, ask, stageFor: createStage({ tasks }) });
  const meOf = createAccount({ delivery: adapters.delivery ?? given.delivery, githubRead: adapters.githubRead ?? createGithubRead(given) });
  const change = createChange({ look, branch, file, meOf, tasks, project, tell, askToConfirm: given.askToConfirm, now: adapters.now ?? (() => new Date()) });
  giveTeamReader(createReader({ project, file, ask }));

  const about = (act) => async (request) => {
    const folder = project.seen(request);
    const task = await tasks.store.read(request.id);
    if (!task) throw new CommandError('task-gone');
    project.seen(request);
    return act({ folder, task }, request);
  };

  return {
    'team.read': about(async (one, { mark = null }) => (await look(one, mark)).view),
    'team.change': project.changing(limited(about(change), SELDOM)),
  };
}
