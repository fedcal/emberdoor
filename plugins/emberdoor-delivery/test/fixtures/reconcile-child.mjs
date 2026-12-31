/**
 * One `reconcile` as a process of its own, against the fixture platform. For the tests that run two at
 * once or kill one:   node reconcile-child.mjs '{ root, url, options, offline, killAt }'
 *
 *   offline   the tasks to answer with, without the server (its process is busy waiting for this one)
 *   killAt    the number of the write at which this process kills itself: 0 is before the first one
 */
import { spawnSync } from 'node:child_process';
import { reconcile } from '../../lib/reconcile.mjs';
import { adapterFor, changedPart } from './platform.mjs';
import { PASSING } from './history.mjs';
import { kernel } from './kernel.mjs';

const { root, url, options, offline, killAt = null } = JSON.parse(process.argv[2]);
const WRITES = ['hash-object', 'read-tree', 'update-index', 'write-tree', 'commit-tree', 'push', 'update-ref'];
let writes = 0;
const mayDie = () => { if (writes === killAt) process.kill(process.pid, 'SIGKILL'); writes += 1; };

const spawn = (cmd, args, opts) => {
  if (args.some((a) => WRITES.includes(a))) mayDie();
  return spawnSync(cmd, args, opts);
};
const kept = (id, keys) => ({ status: 'ok', id: offline[id].id, ...Object.fromEntries(keys.map((k) => [k, offline[id][k]])) });
const parts = adapterFor(url);
const withForge = changedPart(parts, 'forge', 'github', (a) => {
  const without = offline ? { readChanges: async (id) => kept(id, ['branches', 'changes']), readCheck: async () => ({ status: 'ok', check: null }), writeCheck: async () => ({ status: 'ok' }) } : {};
  return { ...a, writeCheck: async (...args) => { mayDie(); return a.writeCheck(...args); }, ...without };
});
const facts = !offline ? withForge : changedPart(
  changedPart(withForge, 'tracker', 'jira', (a) => ({ ...a, readItems: async (id) => kept(id, ['project', 'items']) })),
  'ci', 'github-actions', (a) => ({ ...a, readTaskRuns: async (id) => kept(id, ['candidates', 'tests', 'deployments', 'observations']) }),
);
const now = () => Date.parse('2026-12-24T10:00:00Z');
const http = { adapters: { facts }, client: { sleep: async () => {} } };
const report = await reconcile({ root, kernel, seams: PASSING, now, env: process.env, spawn, http }, options);
console.log(JSON.stringify({ ...report, writes }));
process.exitCode = report.exitCode;
