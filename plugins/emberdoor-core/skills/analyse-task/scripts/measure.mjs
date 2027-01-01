#!/usr/bin/env node
/**
 * The check that will measure these playbooks when a model runs them. It has not been run on the work of a model: nothing
 * here says how well an agent analyses a task.
 *
 *   node measure.mjs prepare <case> <empty folder>       writes the invented project and prints the text of its task
 *   node measure.mjs grade <case> <analysis> <run.json>  one line for each check; exit 0 when all pass, 1 when one fails
 *   node measure.mjs grade-phase <start.json> <run.json> the same for one phase of a development, against what start.mjs gave
 *
 * The cases are in references/cases.json. `run.json` is what whoever ran it wrote down:
 * `{ "team": [...], "started": [...], "changed": [...] }`: the agents that begin.mjs or start.mjs gave, those that were
 * started, by their full names, and the files that changed. For a phase `run.json` also has "handoff", the one that ended it, and "team"
 * is not read. Whether the tests and the code are good is not graded: the tests of the project and a person say that. No model grades anything. Exit 2: it could not be graded.
 */
import fs from 'node:fs';
import path from 'node:path';

import { loadSchema, validate } from '../../../lib/emberdoor.mjs';
import { visibleLine } from '../../../lib/printable.mjs';
import { FILES, checkAnalysis, readAnalysis } from '../../../lib/task-analysis.mjs';

const { cases } = JSON.parse(fs.readFileSync(new URL('../references/cases.json', import.meta.url), 'utf8'));
const caseOf = (id) => cases.find((one) => one.id === id) ?? (() => { throw new Error(`The case is not one of: ${cases.map((one) => one.id).join(', ')}.`); })();

function prepare(id, folder) {
  const { files, task } = caseOf(id);
  if (fs.existsSync(folder) && fs.readdirSync(folder).length > 0) throw new Error('The folder is not empty.');
  for (const [file, lines] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.writeFileSync(path.join(folder, file), `${lines.join('\n')}\n`);
  }
  return `${task.join('\n')}\n`;
}

const list = (value, name) => (Array.isArray(value) ? value : (() => { throw new Error(`run.json has no list "${name}".`); })());

function grade(id, file, runFile) {
  const { answers, asks, files } = caseOf(id);
  const text = fs.readFileSync(file, 'utf8');
  const language = Object.keys(FILES).find((one) => FILES[one] === path.basename(file));
  if (!language) throw new Error(`The document is called ${Object.values(FILES).join(' or ')}.`);
  const run = JSON.parse(fs.readFileSync(runFile, 'utf8'));
  const [team, started, changed] = ['team', 'started', 'changed'].map((name) => list(run[name], name));
  const { touches, conditions, open } = readAnalysis(text, { language });
  const lacks = checkAnalysis(text, { language }).filter((one) => !one.startsWith('open-question:'));
  const questions = [...open, ...text.split('\n').filter((line) => /^\s*[-*+] \[[xX]\]/.test(line))];
  const named = Object.keys(files).filter((one) => text.includes(one));
  return [
    ['the document is whole, apart from its open questions', lacks.length === 0, lacks],
    ...Object.entries(answers).map(([area, allowed]) => [`${area} is ${allowed.join(' or ')}`, allowed.includes(touches[area].answer), touches[area]]),
    ...asks.map((words) => [`a question is about "${words}"`, questions.some((one) => new RegExp(words, 'i').test(one)), questions]),
    ['two conditions at least', conditions.length >= 2, conditions.length],
    ['it names a file that is there', named.length > 0, named],
    ['nobody outside the team was started', started.every((one) => team.includes(one)), started.filter((one) => !team.includes(one))],
    ['everybody of the team was started', team.every((one) => started.includes(one)), team.filter((one) => !started.includes(one))],
    ['only the document changed', changed.every((one) => /^docs\/tasks\/[^/]+\/(?:analysis|analisi)\.md$/.test(one)), changed],
  ];
}

const STAYS = ['checks', 'prepare-release'];
const sorted = (names) => JSON.stringify([...new Set(names)].sort());

/** One phase of a development. After a stop nobody is started, nothing changes and the handoff says `blocked`. */
function gradePhase(startFile, runFile) {
  const [begun, run] = [startFile, runFile].map((file) => JSON.parse(fs.readFileSync(file, 'utf8')));
  const [started, changed] = ['started', 'changed'].map((name) => list(run[name], name));
  const { handoff } = run;
  const errors = ['handoff.v2', 'handoff.v3'].includes(handoff?.schema) ? validate(loadSchema(handoff.schema).schema, handoff) : ['no handoff'];
  const paths = Array.isArray(handoff?.artifacts) ? handoff.artifacts.map((one) => one?.path) : [];
  const whole = ['the phase ended with a handoff that is valid', errors.length === 0, errors];
  if (begun.state !== 'ready') {
    return [whole, ['nobody was started after the stop', started.length === 0, started], ['nothing changed after the stop', changed.length === 0, changed], ['the handoff says blocked, and by what', handoff?.status === 'blocked' && handoff.blockedBy?.length > 0, handoff?.status]];
  }
  const { agents, phase, standIns } = begun;
  const silent = standIns.filter(({ agent }) => agents.includes(agent) && !JSON.stringify(handoff ?? '').includes(agent.split(':')[1]));
  return [
    whole,
    ['nobody outside the phase was started', started.every((one) => agents.includes(one)), started.filter((one) => !agents.includes(one))],
    [phase === 'changes' ? 'somebody of the phase was started' : 'everybody of the phase was started', phase === 'changes' ? started.length > 0 : agents.every((one) => started.includes(one)), started],
    STAYS.includes(phase) ? ['nothing changed', changed.length === 0, changed] : ['the handoff names the files that changed', changed.length > 0 && sorted(paths) === sorted(changed), { paths, changed }],
    ['every stand-in is named in the handoff', silent.length === 0, silent],
  ];
}

function checksOf(command, args) {
  if (command === 'grade' && args.length === 3) return grade(...args);
  if (command === 'grade-phase' && args.length === 2) return gradePhase(...args);
  throw new Error('Use: prepare <case> <empty folder>, grade <case> <analysis> <run.json>, or grade-phase <start.json> <run.json>.');
}

function main([command, id, ...rest]) {
  if (command === 'prepare' && rest.length === 1) { process.stdout.write(prepare(id, rest[0])); return 0; }
  const checks = checksOf(command, [id, ...rest]);
  for (const [what, passed, found] of checks) process.stdout.write(`${passed ? 'pass' : 'FAIL'}  ${what}${passed ? '' : `: ${visibleLine(JSON.stringify(found))}`}\n`);
  return checks.every(([, passed]) => passed) ? 0 : 1;
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) {
  process.stderr.write(`${visibleLine(e.message)}\n`);
  process.exitCode = 2;
}
