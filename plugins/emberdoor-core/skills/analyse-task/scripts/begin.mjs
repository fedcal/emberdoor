#!/usr/bin/env node
/**
 * The first step of the analysis of a task: where the document goes, in which language, its form, and who works on it.
 *
 *   node begin.mjs [<key>] [--depth short|full|deep] [--phase analysis|analysis-changes]
 *
 * Run in the folder of the task. In a run that the desktop app started, the key and the folder come from its order and are not
 * given here. The language is that of the analysis that is there, or of the rules on the main branch, or English.
 *
 * An analysis that is on the disk and in no commit was begun by a run that was stopped: it is `unfinished`, and is gone on with.
 * `conventions` names the instructions of the project at the commit that is open here.
 *
 * It prints one JSON object, writes nothing and starts nothing. Exit 0: `ready`. Exit 1: `stopped`, and `why` says what has
 * to change. Exit 2: `not-judged`: without a repository that can be read there is no analysis.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { runGit } from '../../../lib/safe-git.mjs';
import { printJson } from '../../../lib/printable.mjs';
import { FILES, MOST_QUESTIONS, SECTIONS, analysisTeam, analysisWork, formOf } from '../../../lib/task-analysis.mjs';
import { pluginsHere } from '../../../lib/task-team.mjs';
import { conventionsAt, handoffKind, isOnMain, placeOf, rulesOnMain, waveOf } from '../../develop-task/scripts/approved.mjs';
import { analysisIn, filesAt } from '../../develop-task/scripts/stored.mjs';

const PHASES = ['analysis', 'analysis-changes'];
const why = (id, text) => ({ id, text });

/** The names in the folder of the task that are an analysis, also with other capital letters. */
function analysesIn(root, folder) {
  const dir = path.join(root, folder);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((name) => Object.values(FILES).includes(name.toLowerCase()));
}

function begin({ key, root }, { depth, phase }) {
  const { agents, asks } = analysisWork(depth);
  const commit = runGit(root, ['rev-parse', 'HEAD']).trim();
  if (isOnMain(root)) return { state: 'stopped', why: [why('on-the-main-branch', `The main branch is open here. The analysis of this task has a branch of its own, analysis/${key}.`)] };
  const folder = `docs/tasks/${key}/`;
  const names = analysesIn(root, folder);
  const there = Object.keys(FILES).find((one) => FILES[one] === names[0]);
  if (names.length > 1 || (names.length === 1 && !there)) return { state: 'stopped', why: [why('other-name', `In ${folder} there can be one file, ${Object.values(FILES).join(' or ')}, with exactly that name.`)] };
  const isSaved = analysisIn(filesAt(root, commit, folder), folder).problem !== 'no-analysis';
  if (phase === 'analysis' && there && isSaved) return { state: 'stopped', why: [why('already-there', 'This task has an analysis. Start the phase analysis-changes to make a new version of it.')] };
  if (phase === 'analysis-changes' && !(there && isSaved)) return { state: 'stopped', why: [why('no-analysis', 'There is no analysis to change yet.')] };
  const language = there ?? rulesOnMain(root).rules?.analysisLanguage ?? 'en';
  const here = analysisTeam(depth, { installed: pluginsHere({ root }) });
  const titles = (parts) => parts.map((id) => SECTIONS.find((one) => one.id === id).title[language]);
  return {
    state: 'ready', why: [], task: key, phase, depth, asks, language, branch: `analysis/${key}`, file: `${folder}${FILES[language]}`, commit, wave: waveOf(key, phase), mostQuestions: MOST_QUESTIONS, conventions: conventionsAt(root, commit),
    team: agents.map(({ id, does, parts, contract }) => ({ id, does, parts: titles(parts), contract, available: here.find((one) => one.id === id).available })),
    ...(there && !isSaved ? { unfinished: true } : {}),
    ...(there ? {} : { form: formOf({ language, key, depth, commit }) }),
  };
}

function answerFor(args) {
  try {
    const { values: { depth, phase }, positionals } = parseArgs({ args, options: { depth: { type: 'string', default: 'full' }, phase: { type: 'string', default: 'analysis' } }, allowPositionals: true });
    if (positionals.length > 1) throw new Error('Give one key.');
    if (!PHASES.includes(phase)) throw new Error(`The phase is not one of: ${PHASES.join(', ')}.`);
    return begin(placeOf(positionals[0]), { depth, phase });
  } catch (e) {
    return { state: 'not-judged', why: [why('could-not-judge', e.message)] };
  }
}

const answer = answerFor(process.argv.slice(2));
process.exitCode = { ready: 0, stopped: 1 }[answer.state] ?? 2;
process.stdout.write(`${printJson({ format: 1, handoff: handoffKind(), ...answer })}\n`);
