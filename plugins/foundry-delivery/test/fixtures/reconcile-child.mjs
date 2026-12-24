/**
 * One `reconcile` as a process of its own, against the fixture platform. For the tests that run two at
 * once or kill one:   node reconcile-child.mjs '{ root, url, options, offline, killAt }'
 *
 *   offline   the tasks to answer with, without the server (its process is busy waiting for this one)
 *   killAt    the number of the write at which this process kills itself: 0 is before the first one
 */
import { spawnSync } from 'node:child_process';
import { reconcile } from '../../lib/reconcile.mjs';
import { adapterFor } from './platform.mjs';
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
const online = adapterFor(url);
const withoutServer = {
  readTask: async (id) => ({ status: 'ok', facts: offline[id] }),
  readCheck: async () => ({ status: 'ok', check: null }),
  writeCheck: async () => ({ status: 'ok' }),
};
const facts = {
  ...online,
  create: (given) => {
    const a = online.create(given);
    return { ...a, writeCheck: async (...args) => { mayDie(); return a.writeCheck(...args); }, ...(offline ? withoutServer : {}) };
  },
};
const now = () => Date.parse('2026-12-24T10:00:00Z');
const http = { adapters: { facts: { github: facts } }, client: { sleep: async () => {} } };
const report = await reconcile({ root, kernel, seams: PASSING, now, env: process.env, spawn, http }, options);
console.log(JSON.stringify({ ...report, writes }));
process.exitCode = report.exitCode;
