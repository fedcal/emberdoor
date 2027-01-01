#!/usr/bin/env node
/**
 * The first step of every phase of the development of a task: may it start, and with whom.
 *
 *   node start.mjs [<key>] [--phase tests|code|documents|checks|changes|prepare-release]
 *
 * Run in the folder of the task. In a run that the desktop app started, the key and the folder come from its order and are
 * not given here. It reads the approval, the approved analysis and the choice of a person from git, and works the team out
 * again from the facts of the analysis with scripts/task-team.mjs: a saved proposal is never used.
 *
 * It prints one JSON object, writes nothing and starts nothing.
 * Exit 0: `ready`. Exit 1: `stopped`, and `why` says what has to change. Exit 2: `not-judged`, which starts nothing either.
 */
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

import { printJson } from '../../../lib/printable.mjs';
import { contractProblems } from '../../../lib/contract-rules.mjs';
import { loadSchema, validate } from '../../../lib/emberdoor.mjs';
import { runGit } from '../../../lib/safe-git.mjs';
import { readAnalysis, touchesIn } from '../../../lib/task-analysis.mjs';
import { approvedAnalysis, approvedConventions, handoffKind, isOnMain, placeOf, waveOf } from './approved.mjs';

const TEAM = fileURLToPath(new URL('../../../scripts/task-team.mjs', import.meta.url));
/** The stages of the team that work in each phase (interface 3.3). `documents` has a phase of its own only without `code`. */
const STAGES = Object.freeze({
  tests: ['tests'], code: ['code', 'documents'], documents: ['documents'], checks: ['checks'], changes: ['tests', 'code', 'documents'], 'prepare-release': ['prepare-release'],
});
/** The phases that commit, so each leaves the proofs of the conditions in order. */
const WRITES = Object.freeze(['tests', 'code', 'documents', 'changes']);
const NOT_CHECKED = Object.freeze([
  { id: 'task-text', text: 'Whether the text of the task on its platform is still the one that was approved. The app reads it again before it starts a run.' },
  { id: 'main-branch', text: 'Whether the list of who approves is the newest one. It is read as this clone fetched it last.' },
  { id: 'who-worked', text: 'Whether the person who approved had worked on the analysis and did not say so.' },
]);

const why = (id, text) => ({ id, text });
const stop = (...reasons) => ({ state: 'stopped', why: reasons });

/** What a person changed in the team, when it is whole and was said of this version of this task. */
function choiceProblem(value, { key, document }) {
  if (value === undefined || validate(loadSchema('task-team.v1').schema, value).length > 0 || contractProblems('task-team.v1', value).length > 0) return why('choice-damaged', 'The file with the chosen team does not follow task-team.v1.');
  if (value.task !== key) return why('choice-of-another-task', 'The chosen team is that of another task.');
  return value.analysis === document ? null : why('choice-of-another-version', 'The team was chosen for another version of the analysis. A person has to confirm it again.');
}

function askTeam(root, facts, choice) {
  const { stdout, error } = spawnSync(process.execPath, [TEAM], { cwd: root, encoding: 'utf8', input: JSON.stringify({ ask: 'proposal', facts, choice }), windowsHide: true });
  if (error) throw error;
  const answer = JSON.parse(stdout);
  if (answer.problem) throw new Error(answer.problem);
  return answer;
}

/** Every reason why the team is not ready, in the words of the program of the team. */
function reasonsOf({ empty, lacking, notAgents, missing, conflicts, gaps, refused }) {
  return [
    ...(empty ? [why('nobody', 'The team has nobody.')] : []),
    ...gaps.map(({ rule, text }) => why(rule, text)),
    ...lacking.map(({ id, text }) => why('cannot-be-removed', `${id}: ${text}`)),
    ...notAgents.map(() => why('not-an-agent', 'A name in the team is not an agent of the plugins.')),
    ...missing.map(({ id, available }) => why('not-available', `${id} is not available here (${available}). Nobody takes its place.`)),
    ...[...conflicts, ...refused].map(({ id, why: reason, text }) => why(reason, id ? `${id}: ${text}` : text)),
  ];
}

const membersOf = ({ proposal, change }) => change?.team ?? proposal.team.map((id) => ({ id, stages: proposal.agents.find((a) => a.id === id).stages }));

function phasesOf(team) {
  const inPhase = (phase) => team.filter(({ stages }) => STAGES[phase].some((s) => stages.includes(s))).map(({ id }) => id);
  const hasCode = team.some(({ stages }) => stages.includes('code'));
  return Object.fromEntries(Object.keys(STAGES).map((phase) => [phase, phase === 'documents' && hasCode ? [] : phase === 'code' && !hasCode ? [] : inPhase(phase)]));
}

/** Who writes code that is not their trade, for the record: who chose it, when, who tests it and who reads it. */
function standInsOf({ check }, choice) {
  return check.covered.map(({ kind, by: agent, specialist, tests, reads }) => {
    const { by, at } = choice.changes.find((one) => one.change === 'stands-in' && one.agent === agent && one.kind === kind);
    return { agent, kind, specialist, chosenBy: by, at, tests, reads };
  });
}

/** The form of the file with the proofs (interface 1.5). Nobody types the key, the version or its digest. */
function proofsOf(key, { text, language, document }, { version }) {
  const conditions = readAnalysis(text, { language }).conditions.map(({ id }) => ({ id, proofs: [] }));
  return { file: `docs/tasks/${key}/proofs.json`, form: { schema: 'task-proofs.v1', producedBy: 'develop-task', task: key, analysis: { version, document }, conditions } };
}

function begin(key, root, phase) {
  if (isOnMain(root)) return stop(why('on-the-main-branch', 'The main branch is open here. The development of a task has a branch of its own.'));
  const { state, why: reasons, analysis, approval, choice, lacks } = approvedAnalysis(root, key);
  if (state !== 'approved') return { state, why: reasons, ...(lacks ? { lacks } : {}) };
  const wrong = choice && choiceProblem(choice.value, { key, document: analysis.document });
  if (wrong) return stop(wrong);
  const { touches, problem } = touchesIn(analysis.text);
  const answer = askTeam(root, { touches }, choice?.value ?? null);
  if (answer.check.state !== 'ok') return stop(...reasonsOf(answer.check), ...(problem ? [why(problem, 'The analysis has no table of what the task touches that can be read.')] : []));
  const phases = phasesOf(membersOf(answer));
  if (phase && phases[phase].length === 0) return { ...stop(why('nobody-in-this-phase', `Nobody of the team works in the phase ${phase}.`)), phases };
  const { path, language, document } = analysis;
  return {
    state: 'ready', why: [], task: key, analysis: { path, language, document }, approval, phases,
    ...(phase ? { phase, agents: phases[phase], wave: waveOf(key, phase) } : {}),
    ...(WRITES.includes(phase) ? { proofs: proofsOf(key, analysis, approval) } : {}),
    standIns: choice ? standInsOf(answer, choice.value) : [], commit: runGit(root, ['rev-parse', 'HEAD']).trim(), conventions: approvedConventions(root, path), notChecked: NOT_CHECKED,
  };
}

function answerFor(args) {
  try {
    const { values: { phase }, positionals } = parseArgs({ args, options: { phase: { type: 'string' } }, allowPositionals: true });
    if (positionals.length > 1) throw new Error('Give one key.');
    if (phase !== undefined && !Object.hasOwn(STAGES, phase)) throw new Error(`The phase is not one of: ${Object.keys(STAGES).join(', ')}.`);
    const { key, root } = placeOf(positionals[0]);
    return begin(key, root, phase);
  } catch (e) {
    return { state: 'not-judged', why: [why('could-not-judge', e.message)] };
  }
}

const answer = answerFor(process.argv.slice(2));
process.exitCode = { ready: 0, stopped: 1 }[answer.state] ?? 2;
process.stdout.write(`${printJson({ format: 1, handoff: handoffKind(), ...answer })}\n`);
