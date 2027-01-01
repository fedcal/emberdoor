#!/usr/bin/env node
/**
 * Do the proofs of a task belong to its analysis, and are the tests they name in the files of a commit?
 *
 *   node proofs.mjs [<key>] [--commit <the whole id>]
 *
 * Run in the folder of the project. In a run that the desktop app started, the key and the folder come from its order. Without
 * `--commit` it is the commit that is open here. It compares `docs/tasks/<key>/proofs.json` with the analysis and the files, all
 * as git stores them at that commit (interface 1.5 of docs/requirements/app-tasks-interfaces.md).
 *
 * It prints one JSON object, writes nothing, and never starts a command that the file names. `found` is no result: the name of the
 * test stands in the file, and whether it passes is known only from a check that ran on the same commit.
 * Exit 0: `complete`. Exit 1: `lacking`, and `problems` says what. Exit 2: `not-judged`, which is not a yes.
 */
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';

import { printJson } from '../../../lib/printable.mjs';
import { readAnalysis } from '../../../lib/task-analysis.mjs';
import { placeOf } from './approved.mjs';
import { analysisIn, branchOf, bytesOf, commitOf, filesAt, isPlain, jsonOf, textOf, versionsOf } from './stored.mjs';

const TEXTS = {
  'no-proofs': 'There is no file with the proofs of this task at this commit.',
  'proofs-damaged': 'The file with the proofs does not follow task-proofs.v1.',
  'proofs-of-another-task': 'The proofs are those of another task.',
  'proofs-of-another-version': 'The proofs were written for another version of the analysis than the one at this commit.',
  'no-analysis': 'There is no analysis of this task at this commit.',
  'two-languages': 'The analysis is there in two languages, and nobody could say which one counts.',
  'other-name': 'The analysis has a name with other capital letters than it should have.',
  'not-a-plain-file': 'The analysis or the file with the proofs is a link, not a file.',
  'analysis-not-text': 'The analysis is not text in UTF-8.',
  'analysis-without-conditions': 'The analysis has no condition, or two with the same number.',
  'condition-missing': 'The analysis has this condition, and the file says nothing about its proofs.',
  'not-in-the-analysis': 'The file has a condition that is not in this version of the analysis.',
  'no-such-file': 'The file of a proof is not a file of this commit.',
  'no-such-test': 'The name of the test does not stand in its file.',
  'file-not-read': 'The file of a test is not text in UTF-8, or is too large to be read.',
};
const NOT_CHECKED = {
  result: 'Whether a test passes, is skipped or tests anything. Only a check that ran on this commit gives a result.',
  version: 'The number of the version. The branch of the analysis is gone, never had this text, or a part of its history is not here. The digest was compared.',
};
const problem = (id, more = {}) => ({ id, text: TEXTS[id], ...more });
const notChecked = (...ids) => ids.map((id) => ({ id, text: NOT_CHECKED[id] }));

/* ------------------------------------------------------------------ one proof */

const LETTER = /[\p{L}\p{N}_]/u;

/** Does the name stand there whole? One with spaces is not found in the middle of a longer sentence either. */
function standsIn(text, name) {
  const [first, last] = [name[0], name.at(-1)].map((char) => LETTER.test(char));
  const isLonger = (before, after) => (first && (LETTER.test(before.at(-1) ?? '') || (/\s/.test(name) && /[\p{L}\p{N}_][ \t]+$/u.test(before))))
    || (last && /^[ \t]*[\p{L}\p{N}_]/u.test(after));
  for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + 1)) {
    if (!isLonger(text.slice(Math.max(0, at - 20), at), text.slice(at + name.length, at + name.length + 20))) return true;
  }
  return false;
}

/** The texts of the files of a commit, each read once: `{ isThere, text }`, with a null text when it cannot be read. */
function readerOf(root, commit) {
  const kept = new Map();
  const read = (path) => {
    const file = filesAt(root, commit, path).find((one) => one.file === path);
    if (!file || !isPlain(file)) return { isThere: false, text: null };
    try { return { isThere: true, text: textOf(bytesOf(root, file)) }; } catch { return { isThere: true, text: null }; }
  };
  return (path) => {
    if (!kept.has(path)) kept.set(path, read(path));
    return kept.get(path);
  };
}

/** The state of a proof, and the id of its problem when it has one. */
function stateOf({ kind, file, name }, fileAt) {
  const { isThere, text } = file === undefined ? { isThere: true, text: null } : fileAt(file);
  if (!isThere) return ['not-found', 'no-such-file'];
  if (kind !== 'test') return [kind, null];
  if (text === null) return ['not-known', 'file-not-read'];
  return standsIn(text, name) ? ['found', null] : ['not-found', 'no-such-test'];
}

/* ------------------------------------------------------------------ the two files */

/** The analysis at the commit with the ids of its conditions, or what stops the comparison. */
function analysisAt(root, files, folder) {
  const found = analysisIn(files, folder);
  if (found.problem) return { problem: found.problem };
  const bytes = bytesOf(root, found);
  const text = textOf(bytes);
  if (text === null) return { problem: 'analysis-not-text' };
  const ids = readAnalysis(text, { language: found.language }).conditions.map(({ id }) => id);
  if (ids.length === 0 || new Set(ids).size < ids.length) return { problem: 'analysis-without-conditions' };
  return { problem: null, ids, blob: found.id, path: found.file, document: `sha256:${createHash('sha256').update(bytes).digest('hex')}` };
}

/** The numbers under which this text is a version, the newest last, or null when the branch or its history is not here. */
function numbersOf(root, key, { commit, folder, blob }) {
  const versions = branchOf(root, key) && versionsOf(root, key, { here: commit, folder });
  const numbers = (versions || []).flatMap((id, i) => (id === blob ? [i + 1] : []));
  return numbers.length > 0 ? numbers : null;
}

/** `{ problem, value }`: the file with the proofs, when it is that of this version of this task. */
function proofsAt(root, files, { key, folder, document, numbers }) {
  const file = files.find((one) => one.file === `${folder}proofs.json`);
  if (!file) return { problem: 'no-proofs' };
  if (!isPlain(file)) return { problem: 'not-a-plain-file' };
  const value = jsonOf(root, file, 'task-proofs.v1');
  if (!value) return { problem: 'proofs-damaged' };
  if (value.task !== key) return { problem: 'proofs-of-another-task' };
  const isSame = value.analysis.document === document && (numbers === null || numbers.includes(value.analysis.version));
  return isSame ? { problem: null, value } : { problem: 'proofs-of-another-version' };
}

function compared(ids, value, fileAt) {
  const looked = ids.map((id) => {
    const said = value.conditions.find((one) => one.id === id);
    const proofs = (said?.proofs ?? []).map((proof) => ({ proof, answer: stateOf(proof, fileAt) }));
    const lacks = proofs.filter(({ answer: [, lack] }) => lack).map(({ proof, answer: [, lack] }) => problem(lack, { condition: id, of: proof.of }));
    return {
      condition: { id, proofs: proofs.map(({ proof, answer: [state] }) => ({ ...proof, state })) },
      problems: said ? lacks : [problem('condition-missing', { condition: id })],
    };
  });
  const foreign = value.conditions.filter(({ id }) => !ids.includes(id)).map(({ id }) => problem('not-in-the-analysis', { condition: id }));
  return { conditions: looked.map(({ condition }) => condition), problems: [...looked.flatMap(({ problems }) => problems), ...foreign] };
}

/** What surely lacks is said first: a file that could not be read makes the rest unknown, and not better. */
function stateFrom(problems) {
  if (problems.some(({ id }) => id !== 'file-not-read')) return 'lacking';
  return problems.length > 0 ? 'not-judged' : 'complete';
}

function look(key, root, asked) {
  const commit = asked ? commitOf(root, asked) : commitOf(root, 'HEAD');
  if (!commit) throw new Error('This commit is not in the project.');
  const folder = `docs/tasks/${key}/`;
  const files = filesAt(root, commit, folder);
  const place = { task: key, commit, file: `${folder}proofs.json` };
  const { problem: stops, ids, blob, path, document } = analysisAt(root, files, folder);
  if (stops) return { state: 'lacking', ...place, problems: [problem(stops)], conditions: [], notChecked: notChecked('result') };
  const numbers = numbersOf(root, key, { commit, folder, blob });
  const { problem: wrong, value } = proofsAt(root, files, { key, folder, document, numbers });
  const version = numbers && (numbers.includes(value?.analysis.version) ? value.analysis.version : numbers.at(-1));
  const { conditions, problems } = wrong ? { conditions: ids.map((id) => ({ id, proofs: [] })), problems: [problem(wrong)] } : compared(ids, value, readerOf(root, commit));
  return {
    state: stateFrom(problems), ...place, analysis: { path, document, version }, problems, conditions,
    notChecked: notChecked('result', ...(numbers ? [] : ['version'])),
  };
}

function answerFor(args) {
  try {
    const { values: { commit }, positionals } = parseArgs({ args, options: { commit: { type: 'string' } }, allowPositionals: true });
    if (positionals.length > 1) throw new Error('Give one key.');
    if (commit !== undefined && !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit)) throw new Error('Give the whole id of the commit.');
    const { key, root } = placeOf(positionals[0]);
    return look(key, root, commit);
  } catch (e) {
    return { state: 'not-judged', problems: [{ id: 'could-not-judge', text: e.message }], conditions: [], notChecked: notChecked('result') };
  }
}

const answer = answerFor(process.argv.slice(2));
process.exitCode = { complete: 0, lacking: 1 }[answer.state] ?? 2;
process.stdout.write(`${printJson({ format: 1, ...answer })}\n`);
