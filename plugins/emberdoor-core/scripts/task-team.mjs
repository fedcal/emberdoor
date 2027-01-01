#!/usr/bin/env node
/**
 * Who a task needs, for a program that imports nothing from a plugin: the desktop app (interface 1.4 of
 * docs/requirements/app-tasks-interfaces.md).
 *
 *   node scripts/task-team.mjs < question.json     run in the folder of the project
 *
 * One JSON object on standard input, one on standard output, and no arguments. It looks by itself at which plugins are
 * there. It writes nothing and starts nothing.
 *
 * Exit 0: the team is ready (`check.state` is `ok`), or the list of who works on an analysis was given.
 * Exit 1: a good answer, and the team is not ready; `check` says why.
 * Exit 2: it could not be judged, and the answer is `{ "format": 1, "problem": "..." }`.
 *
 * Not read: settings managed by an organisation, and those given to one session with --settings.
 */
import { analysisTeam } from '../lib/task-analysis.mjs';
import { printJson } from '../lib/printable.mjs';
import { changeTeam, checkTeam, loadTeamRules, pluginsHere, proposeTeam, refusedChoice } from '../lib/task-team.mjs';

const MAX_BYTES = 1024 * 1024;

const own = (o, key) => (o !== null && typeof o === 'object' && !Array.isArray(o) && Object.hasOwn(o, key) ? o[key] : undefined);

/** One change of a `task-team.v1` file. Whoever can push can write that file, so nothing in it is taken as it is. */
function understood(change) {
  if (typeof own(change, 'agent') !== 'string') return false;
  if (change.change !== 'stands-in') return ['added', 'removed'].includes(change.change);
  const kind = own(change, 'kind');
  return (kind === null || typeof kind === 'string') && own(change, 'specialist') === (kind === null ? 'not-known' : 'no');
}

/** What the file asks for, or null when any part of it is not understood. */
function choiceFrom(saved) {
  const changes = own(saved, 'changes');
  if (own(saved, 'schema') !== 'task-team.v1' || !Array.isArray(changes) || !changes.every(understood)) return null;
  const having = (what) => changes.filter((c) => c.change === what);
  return { add: having('added').map((c) => c.agent), remove: having('removed').map((c) => c.agent), standIn: having('stands-in').map(({ agent, kind }) => ({ agent, kind })) };
}

function changeFrom(proposal, saved) {
  const choice = choiceFrom(saved);
  return choice ? changeTeam(proposal, choice) : refusedChoice(proposal);
}

/** `{ format, proposal, change, check }`, `{ format, agents }` or `{ format, problem }`. A refused choice never starts as the proposal. */
function answerQuestion(question, options) {
  const problem = (text) => ({ format: 1, problem: text });
  const ask = own(question, 'ask');
  if (ask === 'analysis-team') return { format: 1, agents: analysisTeam(own(question, 'depth'), options) };
  if (ask !== 'proposal') return problem('The question is not one of: proposal, analysis-team.');
  if (own(question, 'choice') === undefined) return problem('The question has no choice. null means that nobody changed the team.');
  const proposal = proposeTeam(question.facts, options);
  const change = question.choice === null ? null : changeFrom(proposal, question.choice);
  const team = change?.team ?? changeTeam(proposal).team;
  const checked = checkTeam(proposal, team.map((m) => m.id), team.flatMap((m) => m.standsIn.map(({ kind }) => ({ agent: m.id, kind }))));
  const refused = change?.refused ?? [];
  return { format: 1, proposal, change, check: { ...checked, state: refused.length ? 'not-ready' : checked.state, refused } };
}

async function readQuestion() {
  if (process.argv.length > 2) throw new Error('This program takes no arguments: the question is one JSON object on standard input.');
  if (process.stdin.isTTY) throw new Error('No question on standard input.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error(`The question is larger than ${MAX_BYTES} bytes.`);
    chunks.push(chunk);
  }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); } catch { throw new Error('The question is not JSON in UTF-8.'); }
}

async function main() {
  try { return answerQuestion(await readQuestion(), { rules: loadTeamRules(), installed: pluginsHere() }); } catch (e) {
    return { format: 1, problem: e.message };
  }
}

function exitCodeOf(answer) {
  if (Object.hasOwn(answer, 'problem')) return 2;
  if (Object.hasOwn(answer, 'agents')) return 0;
  return answer.check.state === 'ok' ? 0 : 1;
}

const answer = await main();
process.exitCode = exitCodeOf(answer);
process.stdout.write(`${printJson(answer, 0)}\n`);
