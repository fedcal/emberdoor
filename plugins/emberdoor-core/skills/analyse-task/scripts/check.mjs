#!/usr/bin/env node
/**
 * Is the analysis of a task whole? Looks at the file on the disk, before it is handed over.
 *
 *   node check.mjs [<key>]
 *
 * In a run that the desktop app started, the key comes from its order. Prints `{ state, file, lacks }`, where `lacks` has one
 * `what:which` for each thing to put right (references/the-document.md says what each means). An open question is among them:
 * the document can be handed over with it, and cannot be approved.
 * Exit 0: whole. Exit 1: something lacks. Exit 2: no analysis that can be read.
 */
import fs from 'node:fs';
import path from 'node:path';

import { printJson } from '../../../lib/printable.mjs';
import { FILES, checkAnalysis } from '../../../lib/task-analysis.mjs';
import { placeOf } from '../../develop-task/scripts/approved.mjs';

function look(args) {
  if (args.length > 1) throw new Error('Give one key.');
  const { key, root } = placeOf(args[0]);
  const found = Object.keys(FILES).filter((language) => fs.existsSync(path.join(root, 'docs/tasks', key, FILES[language])));
  if (found.length !== 1) throw new Error(found.length ? 'The analysis is there in two languages.' : 'There is no analysis of this task here.');
  const file = `docs/tasks/${key}/${FILES[found[0]]}`;
  const text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(path.join(root, file)));
  const lacks = checkAnalysis(text, { language: found[0] });
  return { state: lacks.length ? 'lacks' : 'whole', file, lacks };
}

function answerFor(args) {
  try { return look(args); } catch (e) { return { state: 'not-judged', why: e.message }; }
}

const answer = answerFor(process.argv.slice(2));
process.exitCode = { whole: 0, lacks: 1 }[answer.state] ?? 2;
process.stdout.write(`${printJson({ format: 1, ...answer })}\n`);
