/**
 * `emberdoor delivery area <item> [-- <command>]`: the data of one task (REQ-DELIV-029).
 * Node standard library only.
 *
 * `area` makes the database and the folder of the item, or finds the ones it made before. With a command it runs it there: the variable of the
 * server then holds the address of the task's own database, EMBERDOOR_TASK_FILES the folder and EMBERDOOR_TASK the item. So the tests of
 * the project need no change, and two tasks can run theirs at once. The address is given to the command and never printed.
 *
 * lib/clean-task.mjs removes it. Exit: 0 done, or the command ended with 0; 1 refused, or the command failed; 2 not measured.
 */
import { spawnSync } from 'node:child_process';
import { createGit } from './git.mjs';
import { isItemKey } from './ids.mjs';
import { deploymentCredentialsIn } from './pick.mjs';
import { openTaskDatabase } from './adapters/index.mjs';
import { addressFor, areaOf } from './task-area.mjs';
import { makeFolder, signWorktree } from './task-folder.mjs';
import { readTenant } from './tenant.mjs';
import { clean as cleaned } from './text.mjs';

const EXIT = { ready: 0, passed: 0, cleaned: 0, failed: 1, refused: 1, kept: 1, 'could-not-measure': 2 };
const REPORT = { format: 1, item: null, database: null, files: null };
export const end = (command, more, verdict, reason = null) => ({ command, ...REPORT, ...more, verdict, exitCode: EXIT[verdict], reason });

/** Everything that both commands need, or the answer that ends them. */
export function opened(ctx, command, item) {
  const stop = (verdict, reason, more = {}) => ({ stop: end(command, more, verdict, reason) });
  if (!isItemKey(item)) return stop('could-not-measure', 'that is not the key of an item');
  const { tenant, problems } = readTenant(ctx.root, ctx.kernel);
  if (!tenant) return stop('could-not-measure', `the delivery file cannot be used: ${problems[0].text}`, { item });
  const area = areaOf(tenant, item, ctx.env);
  if (area.status !== 'ok') return stop(area.status, area.reason, { item });
  const tool = area.database ? openTaskDatabase({ url: area.database.url, env: ctx.env }) : null;
  if (area.database && !tool) return stop('could-not-measure', `this version knows no database server of the kind ${cleaned(area.database.url.protocol.replace(':', ''))}`, { item });
  return { tenant, area, tool, git: createGit({ root: ctx.root, kernel: ctx.kernel, env: ctx.env, spawn: ctx.spawn }) };
}

/** The database as it is: `absent`, `there` when it is of this task, or why it is left alone. */
export function databaseNow({ tool, area }) {
  const { name } = area.database;
  const seen = tool.read(name);
  if (seen.status !== 'ok') return { status: 'could-not-measure', reason: seen.reason };
  if (!seen.exists) return { status: 'absent' };
  return seen.mark === area.mark ? { status: 'there' } : { status: 'refused', reason: `the database ${name} is there, and it was not made for this task: look at it, and remove it by hand` };
}

function makeDatabase(o) {
  if (!o.area.database) return null;
  const { name } = o.area.database;
  const now = databaseNow(o);
  if (now.status !== 'absent') return { name, ...now };
  const made = o.tool.create(name, o.area.mark);
  if (made.ok) return { name, status: 'made' };
  // Two runs of one task can meet here: the other one made it.
  const again = databaseNow(o);
  return { name, ...(again.status === 'there' ? again : { status: 'could-not-measure', reason: made.reason }) };
}

const BAD = ['refused', 'could-not-measure'];
export const problemOf = (parts) => parts.find((p) => p?.status === 'refused') ?? parts.find((p) => p?.status === 'could-not-measure') ?? null;

export function area(ctx, { key: item, rest = null }) {
  const o = opened(ctx, 'area', item);
  if (o.stop) return o.stop;
  const held = deploymentCredentialsIn(o.tenant, ctx.env);
  if (held.length) return end('area', { item }, 'refused', `this shell holds a credential of an environment (${held.join(', ')}): the tests of a task must not be able to reach it`);
  const files = o.area.folder ? makeFolder({ root: ctx.root, kernel: ctx.kernel, git: o.git }, o.area.folder, o.area.mark) : null;
  const database = BAD.includes(files?.status) ? null : makeDatabase(o);
  const seen = { item, database: database && { name: database.name, status: database.status, variable: o.area.database.variable }, files: files && { path: files.path ?? o.area.folder, status: files.status } };
  const bad = problemOf([files, database]);
  if (bad) return end('area', seen, bad.status, bad.reason);
  // Only a worktree with this sign is ever removed by `clean`.
  signWorktree({ root: ctx.root, git: o.git }, item, o.area.mark);
  if (!rest?.length) return end('area', seen, 'ready');
  const own = { EMBERDOOR_TASK: item, ...(files ? { EMBERDOOR_TASK_FILES: files.path } : {}), ...(database ? { [o.area.database.variable]: addressFor(o.area.database) } : {}) };
  const r = spawnSync(rest[0], rest.slice(1), { cwd: ctx.root, env: { ...ctx.env, ...own }, windowsHide: true, stdio: ['inherit', ctx.quiet ? 2 : 'inherit', 'inherit'] });
  if (r.error) return end('area', seen, 'could-not-measure', `the command could not be run (${r.error.code ?? 'unknown error'})`);
  return r.status === 0 ? end('area', { ...seen, exit: 0 }, 'passed') : end('area', { ...seen, exit: r.status }, 'failed', `the command ended with exit ${r.status ?? r.signal}`);
}

const WORDS = { ready: 'Ready', passed: 'Done', cleaned: 'Clean: nothing of it is left', failed: 'Failed', refused: 'Refused', kept: 'Not all of it is gone', 'could-not-measure': 'Could not measure' };
const lineOf = (what, p) => `  ${what} ${cleaned(p.path ?? p.name ?? '')}: ${p.status}${p.reason ? `, ${cleaned(p.reason, 300)}` : ''}`;
export const renderArea = (r) => [
  ...(r.database ? [lineOf('database', r.database)] : []),
  ...[r.files ?? []].flat().map((f) => lineOf('folder', f)),
  ...(r.worktrees ?? []).flatMap((w) => [lineOf('worktree', w), ...(w.status === 'removed' ? w.ignored.map((n) => `    with it ${cleaned(n, 2000)}`) : [])]),
  `${WORDS[r.verdict]}${r.reason ? `: ${cleaned(r.reason, 400)}` : ''} (exit ${r.exitCode})`,
].join('\n');
