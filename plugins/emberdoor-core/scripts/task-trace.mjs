#!/usr/bin/env node
/**
 * What is kept of a task, for a program that imports nothing from a plugin: the desktop app (interface 3.12 of
 * docs/requirements/app-tasks-interfaces.md).
 *
 *   node scripts/task-trace.mjs < question.json
 *
 * One JSON object on standard input, one on standard output, and no arguments:
 *   { "ask": "trace", "folder": "<full path of a folder of the project>", "task": "PRE-70" }
 *   { "format": 1, "trace": <what readTrace() of lib/task-trace.mjs answers> }
 *   { "format": 1, "problem": "..." }                                    the question is not one, or the program failed
 * It only reads, and starts nothing.
 *
 * Exit 0: the task was read, also when nothing is kept of it yet. Exit 2: nobody could look, and the answer is a trace with
 * the state `not-read` and its reason, or a problem. Neither ever means that nothing happened.
 */
import fs from 'node:fs';
import path from 'node:path';

import { printJson } from '../lib/printable.mjs';
import { readTrace } from '../lib/task-trace.mjs';

const MAX_BYTES = 64 * 1024;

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

/** A folder that is gone is a problem: the reader would look in the folders above it, which can be another project. */
const isFolder = (at) => { try { return typeof at === 'string' && path.isAbsolute(at) && fs.statSync(at).isDirectory(); } catch { return false; } };

function answerQuestion(question) {
  const { ask, folder, task } = question ?? {};
  if (ask !== 'trace') throw new Error('The question is not: trace.');
  if (!isFolder(folder)) throw new Error('The question has no folder: the full path of one that is there.');
  if (typeof task !== 'string') throw new Error('The question has no task.');
  return { format: 1, trace: readTrace(folder, task) };
}

async function main() {
  try { return answerQuestion(await readQuestion()); } catch (e) { return { format: 1, problem: e.message }; }
}

const answer = await main();
process.exitCode = answer.trace?.state === 'read' ? 0 : 2;
process.stdout.write(`${printJson(answer, 0)}\n`);
