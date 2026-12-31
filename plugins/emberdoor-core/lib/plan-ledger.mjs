/**
 * Which task of a plan comes next, and which are done (ROADMAP M93, REQ-SP-013): `emberdoor plan next` and `plan done`.
 *
 * The ledger is one JSON line per finished task in `.emberdoor/scratch/plans/`, so a run that was cut short goes on from it
 * and from nothing else. An entry holds the hash of the task: a task changed since then is to be done again.
 *
 * Emberdoor does not run the check of a task itself. A command that a script starts is out of sight of the shell gates, so
 * `plan next` prints one line for the agent's own shell, `( check ) && emberdoor plan done ...`: the entry is written
 * only after the check ended with 0. The entry says that this line was run. It does not prove what the check covers.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { emberdoorInitialised, paths } from './emberdoor.mjs';
import { runGit } from './safe-git.mjs';
import { readPlain, safeAppend } from './safe-write.mjs';

const sha = (text) => createHash('sha256').update(text).digest('hex');
const realOf = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
/** The task without its `status`, which the plan's own author may move. */
const hashOf = ({ status, ...task }) => sha(JSON.stringify(task)).slice(0, 32);

export const planLedger = (root, planFile) => path.join(paths(root).scratch, 'plans', `${sha(path.relative(realOf(root), realOf(planFile))).slice(0, 16)}.jsonl`);

/** The commands that prove a task: its run and verify steps after the last implement step, else all of them. */
export function proofOf(task) {
  const last = task.steps.findLastIndex((s) => s.kind === 'implement');
  const commands = (steps) => [...new Set(steps.filter((s) => ['run', 'verify'].includes(s.kind) && s.command?.trim()).map((s) => s.command.trim()))];
  const after = commands(task.steps.slice(last + 1));
  return after.length ? after : commands(task.steps.filter((s) => s.kind === 'verify'));
}

/** Ids of the finished tasks of this plan. Throws when the ledger is there and cannot be read. */
export function finished(root, planFile, plan) {
  const file = planLedger(root, planFile);
  if (!fs.existsSync(file)) return new Set();
  const hashes = new Map(plan.tasks.map((t) => [t.id, hashOf(t)]));
  const rows = readPlain(file).split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return new Set(rows.filter((r) => hashes.get(r.task) === r.hash).map((r) => r.task));
}

const quote = (s) => (/^[\w./@:-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`);
/** `pipefail`, or the last program of a pipe would answer for a test that failed. */
const guarded = (c) => (c.includes('|') ? `( set -o pipefail; ${c} )` : `( ${c} )`);

/** What to do now: `{ state: 'ready'|'complete'|'stuck', ... }`. */
export function nextTask(root, planFile, plan, cli = 'emberdoor') {
  const done = finished(root, planFile, plan);
  const progress = { done: plan.tasks.filter((t) => done.has(t.id)).map((t) => t.id), total: plan.tasks.length };
  if (progress.done.length === plan.tasks.length) return { state: 'complete', ...progress, closingChecks: plan.closingChecks ?? [] };
  const task = plan.tasks.find((t) => !done.has(t.id) && (t.dependsOn ?? []).every((d) => done.has(d)));
  if (!task) return { state: 'stuck', ...progress, why: 'every task left waits for one that is not finished' };
  const proof = proofOf(task);
  if (!proof.length) return { state: 'stuck', ...progress, why: `${task.id} has no command that proves it` };
  return { state: 'ready', ...progress, task, finish: `${proof.map(guarded).join(' && ')} && ${cli} plan done ${quote(planFile)} ${quote(task.id)}` };
}

/** Writes the entry of a finished task, or says why not. */
export function markDone(root, planFile, plan, id) {
  if (!emberdoorInitialised(root)) return { problem: 'this project has no Emberdoor folder to keep the ledger in: run `emberdoor init`' };
  const task = plan.tasks.find((t) => t.id === id);
  if (!task) return { refused: `the plan has no task ${JSON.stringify(id)}` };
  const done = finished(root, planFile, plan);
  if (done.has(id)) return { already: true };
  const waiting = (task.dependsOn ?? []).filter((d) => !done.has(d));
  if (waiting.length) return { refused: `${id} waits for ${waiting.join(', ')}` };
  if (!proofOf(task).length) return { refused: `${id} has no command that proves it` };
  let commit = null;
  try { commit = runGit(path.dirname(realOf(planFile)), ['rev-parse', 'HEAD'], { timeoutMs: 3000 }).trim(); } catch { /* no git, or no commit yet: the entry says null */ }
  safeAppend(root, planLedger(root, planFile), `${JSON.stringify({ task: id, hash: hashOf(task), checks: proofOf(task), commit, at: new Date().toISOString() })}\n`);
  return { written: true };
}
