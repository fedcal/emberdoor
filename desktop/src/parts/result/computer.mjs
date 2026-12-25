/**
 * The result of the open task (screen E-21): the conditions of its analysis, what the file of the proofs says of each, and
 * what can be checked of that on the commit of the task's branch. Everything only reads.
 */
import { createAnalysisBranch } from '../../computer/tasks/analysis-branch.mjs';
import { createTaskWork } from '../../computer/tasks/task-work.mjs';
import { limited } from '../../core/limit.mjs';
import { plain } from '../../core/plain.mjs';
import { folderOf, readAnalysis } from '../../core/tasks/analysis.mjs';
import { readProofs } from '../../core/tasks/proofs.mjs';
import { resultOf } from '../../core/tasks/result.mjs';

const SELDOM = { most: 20, within: 60_000 };
/** A check of the platform is a job: it names no single test. */
const NO_CHECK_NAMES_A_TEST = () => null;
const nameOf = ({ file, name }) => JSON.stringify([file, name]);

/** For each named test whether the commit has it: true, false, or null when git could not say. */
async function presenceOf(claims, fileAt) {
  const tests = Object.values(claims).flat().filter(({ kind }) => kind === 'test');
  const found = new Map();
  for (const test of tests) {
    const has = await fileAt(test.file).then((text) => text !== null && text.includes(test.name), () => null);
    found.set(nameOf(test), has);
  }
  return (proof) => found.get(nameOf(proof)) ?? null;
}

/** `[]` when there is no file, which is the team as proposed; null when it could not be read or is not one of this task. */
async function teamOf(fileAt, key) {
  try {
    const text = await fileAt(`${folderOf(key)}/team.json`);
    if (text === null) return [];
    const team = JSON.parse(text);
    const isChange = (one) => typeof one?.agent === 'string' && typeof one.change === 'string' && typeof one.by?.accountId === 'string';
    return team.task === key && Array.isArray(team.changes) && team.changes.every(isChange) ? team.changes : null;
  } catch {
    return null;
  }
}

async function checksFor({ work, delivery }, folder, task, commit) {
  const repository = task.source.provider === 'github' ? task.source.place : (await delivery.read(folder)).repository;
  return task.source.provider === 'local' || !repository ? 'none' : work.checks(repository.split('/projects/')[0], commit);
}

async function lookAt({ tasks, branch, work, delivery }, folder, id) {
  const task = await tasks.store.read(id);
  if (!task) return { state: 'gone' };
  const found = await branch.read(folder, task.key);
  const analysis = found.state === 'found' ? readAnalysis(found.text, { language: found.language }) : null;
  if (!analysis?.ok) return { state: 'no-analysis' };
  const made = await work.read(folder, task.key);
  if (made.state !== 'found') return { state: made.state };
  const proofs = readProofs(await made.fileAt(`${folderOf(task.key)}/proofs.json`), task.key);
  // Proofs written for another version of the analysis say nothing about this one.
  const isOld = proofs.state === 'read' && proofs.document !== found.document;
  const claims = isOld ? {} : proofs.claims;
  const checks = await checksFor({ work, delivery }, folder, task, made.commit);
  const team = await teamOf(made.fileAt, task.key);
  const result = resultOf({ conditions: analysis.conditions, claims, has: await presenceOf(claims, made.fileAt), passes: NO_CHECK_NAMES_A_TEST, checks, changed: made.changed, listed: null, team, names: task.names ?? {} });
  return {
    state: 'read', commit: made.commit.slice(0, 7), version: found.versions.length, proofs: isOld ? 'old' : proofs.state, checks,
    conditions: result.conditions.map((one) => ({ ...one, text: plain(one.text), proofs: one.proofs.map((proof) => ({ ...proof, name: proof.name && plain(proof.name), file: proof.file && plain(proof.file), reason: proof.reason && plain(proof.reason) })) })),
    changed: result.files.changed.map(plain), files: result.files.state,
    stoodIn: { state: result.stoodIn.state, entries: result.stoodIn.entries.map(({ agent, kind, by }) => ({ agent: plain(agent), kind: kind && plain(kind), by: by && plain(by) })) },
  };
}

export function commands(given, adapters = {}) {
  const { project, tasks, delivery } = given;
  const used = { tasks, delivery: adapters.delivery ?? delivery, branch: adapters.branch ?? createAnalysisBranch(given), work: adapters.work ?? createTaskWork(given) };
  return { 'result.read': limited(async (request) => lookAt(used, project.seen(request), String(request.id)), SELDOM) };
}
