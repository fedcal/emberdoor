#!/usr/bin/env node
/**
 * Who a task needs, for a program that imports nothing from a plugin: the desktop app (interface 1.4 of
 * docs/requirements/app-tasks-interfaces.md).
 *
 *   node scripts/task-team.mjs < question.json     run in the folder of the project
 *
 * One JSON object on standard input, one on standard output, and no arguments. It looks by itself at which plugins are
 * there. Exit 0: an answer. Exit 2: `{ "format": 1, "problem": "..." }`. It writes nothing and starts nothing.
 * Not read: settings managed by an organisation, and those given to one session with --settings.
 */
import { answerQuestion, loadTeamRules, pluginsHere } from '../lib/task-team.mjs';

const MAX_BYTES = 1024 * 1024;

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

const answer = await main();
process.exitCode = Object.hasOwn(answer, 'problem') ? 2 : 0;
process.stdout.write(`${JSON.stringify(answer)}\n`);
