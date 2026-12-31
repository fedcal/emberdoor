/**
 * Which task of a plan comes next, and which are done (ROADMAP M93, REQ-SP-013): `emberdoor plan next` and `plan done`.
 *
 * The ledger is one JSON line per finished task in `.emberdoor/scratch/plans/`, so a run that was cut short goes on from it
 * and from nothing else. An entry holds the hash of the task: a task changed since then is to be done again.
 *
 * Emberdoor does not run the check of a task itself. A command that a script starts is out of sight of the shell gates, so
 * `plan next` prints one line for the agent's own shell: each check, then `plan ran` with its exit code, then `plan done`.
 * `plan done` writes the entry only when the last recorded result of every check of the task, as it stands now, is 0. A
 * check whose exit code something else hides is refused. The codes are what that shell passed on: somebody who types a
 * 0 by hand is believed, and nothing here proves what a check covers.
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

const rowsOf = (file) => (fs.existsSync(file) ? readPlain(file).split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

/** Ids of the finished tasks of this plan. Throws when the ledger is there and cannot be read. */
export function finished(root, planFile, plan) {
  const file = planLedger(root, planFile);
  const hashes = new Map(plan.tasks.map((t) => [t.id, hashOf(t)]));
  return new Set(rowsOf(file).filter((r) => r.checks && hashes.get(r.task) === r.hash).map((r) => r.task));
}

const quote = (s) => (/^[\w./@:-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`);
/**
 * What hides the exit code of a check, or null. Only `&&` and a pipe may join commands: after `;`, `||`, `&` or a new
 * line another command answers for it, and inside another shell nobody can tell.
 */
export function maskedBy(command) {
  const bare = String(command).replace(/\\[\s\S]|'[^']*'|"(?:\\[\s\S]|[^"\\])*"/g, 'q');
  if (/\n/.test(bare)) return 'a second line';
  if (/(?:^|[\s;&|()])#/.test(bare)) return 'a comment';
  if (/;/.test(bare)) return '`;`';
  if (/\|\|/.test(bare)) return '`||`';
  if (/(?<![&<>])&(?![&>])/.test(bare)) return '`&`';
  if (/(?:^|[\s&|(])(?:\S*\/)?(?:eval|(?:ba|z|da|k|fi)?sh\s+(?:-\S+\s+)*-\w*c)(?=\s|$)/.test(bare)) return 'another shell';
  // `! npm test` passes when the tests fail. Before a search or a test of a file it is how one says "there is none".
  if (/(?:^|&&|[|(])\s*(?:time\s+(?:-p\s+)?)?!\s+(?!(?:git\s+)?(?:[efz]?grep|rg|ag|ack)\s|test\s|\[{1,2}\s)/.test(bare)) return '`!`';
  return /(?:^|[\s&|(])set\s+\+/.test(bare) ? '`set +`' : null;
}
/** The first check of the list that proves nothing, as a sentence, or null. */
export function unprovable(commands) {
  const hit = commands.find(maskedBy);
  return hit ? `the exit code of \`${hit}\` is hidden by ${maskedBy(hit)}: join commands with && only, or put them in a script` : null;
}

/** `pipefail`, or the last program of a pipe would answer for a test that failed. */
const guarded = (c) => (c.includes('|') ? `( set -o pipefail; ${c} )` : `( ${c} )`);

/** What to do now: `{ state: 'ready'|'complete'|'stuck', ... }`. */
export function nextTask(root, planFile, plan, cli = 'emberdoor') {
  const done = finished(root, planFile, plan);
  const progress = { done: plan.tasks.filter((t) => done.has(t.id)).map((t) => t.id), total: plan.tasks.length };
  if (progress.done.length === plan.tasks.length) {
    const closingChecks = plan.closingChecks ?? [];
    return { state: 'complete', ...progress, closingChecks, closingProblem: unprovable(closingChecks.map((c) => c.command)) };
  }
  const task = plan.tasks.find((t) => !done.has(t.id) && (t.dependsOn ?? []).every((d) => done.has(d)));
  if (!task) return { state: 'stuck', ...progress, why: 'every task left waits for one that is not finished' };
  const proof = proofOf(task);
  if (!proof.length) return { state: 'stuck', ...progress, why: `${task.id} has no command that proves it` };
  if (unprovable(proof)) return { state: 'stuck', ...progress, why: `${task.id}: ${unprovable(proof)}` };
  const named = `${quote(planFile)} ${quote(task.id)}`;
  return { state: 'ready', ...progress, task, finish: `${proof.map((c, i) => `{ ${guarded(c)}; ${cli} plan ran ${named} ${i + 1} $?; }`).join(' && ')} && ${cli} plan done ${named}` };
}

const NO_FOLDER = { problem: 'this project has no Emberdoor folder to keep the ledger in: run `emberdoor init`' };
function write(root, planFile, row) {
  let commit = null;
  try { commit = runGit(path.dirname(realOf(planFile)), ['rev-parse', 'HEAD'], { timeoutMs: 3000 }).trim(); } catch { /* no git, or no commit yet: the entry says null */ }
  safeAppend(root, planLedger(root, planFile), `${JSON.stringify({ ...row, commit, at: new Date().toISOString() })}\n`);
}

/** Records how check `n` (from 1) of a task ended: `{ exitCode }`, or why it is not recorded. */
export function markRan(root, planFile, plan, id, n, code) {
  if (!emberdoorInitialised(root)) return NO_FOLDER;
  const task = plan.tasks.find((t) => t.id === id);
  if (!task) return { refused: `the plan has no task ${JSON.stringify(id)}` };
  const command = /^[1-9]\d*$/.test(n) ? proofOf(task)[n - 1] : undefined;
  if (command === undefined) return { refused: `${id} has no check ${JSON.stringify(n)}` };
  if (!/^\d{1,3}$/.test(code) || Number(code) > 255) return { refused: `${JSON.stringify(code)} is not an exit code` };
  write(root, planFile, { task: id, hash: hashOf(task), check: command, exitCode: Number(code) });
  return { exitCode: Number(code) };
}

/** Why the recorded results do not show that the checks passed, or null. */
function notPassed(rows, task) {
  for (const command of proofOf(task)) {
    const last = rows.findLast((r) => r.task === task.id && r.hash === hashOf(task) && r.check === command);
    if (!last) return `there is no recorded result of \`${command}\`: run the whole line that \`plan next\` prints`;
    if (last.exitCode !== 0) return `\`${command}\` ended with ${last.exitCode}`;
  }
  return null;
}

/** Writes the entry of a finished task, or says why not. */
export function markDone(root, planFile, plan, id) {
  if (!emberdoorInitialised(root)) return NO_FOLDER;
  const task = plan.tasks.find((t) => t.id === id);
  if (!task) return { refused: `the plan has no task ${JSON.stringify(id)}` };
  const done = finished(root, planFile, plan);
  if (done.has(id)) return { already: true };
  const waiting = (task.dependsOn ?? []).filter((d) => !done.has(d));
  if (waiting.length) return { refused: `${id} waits for ${waiting.join(', ')}` };
  if (!proofOf(task).length) return { refused: `${id} has no command that proves it` };
  const why = unprovable(proofOf(task)) ?? notPassed(rowsOf(planLedger(root, planFile)), task);
  if (why) return { refused: `${id}: ${why}` };
  write(root, planFile, { task: id, hash: hashOf(task), checks: proofOf(task) });
  return { written: true };
}
