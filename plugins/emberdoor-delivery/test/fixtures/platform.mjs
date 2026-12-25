/**
 * The fixture platform: one HTTP server that plays the tracker and the forge, a bare repository as the
 * remote, and the adapter that reads them. The raw answers hold what a real platform holds and the
 * record must not: a title written by a stranger, a name, an address. `MARKERS` are looked for after.
 *
 *   const p = await platform({ tenant, tasks: { 'ORD-142': facts }, releases: { 'r-7': facts } })
 *   p.clone()        a clone of the remote      p.ctx(root, more)   the context of a command in it
 *   p.server.calls   every request made         p.close()
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { recordingServer, fakeTime } from './server.mjs';
import { kernel } from './kernel.mjs';
import { MARKER_TOKEN, cleanEnv, tempDir, tenant as example } from './project.mjs';
import { PASSING } from './history.mjs';
import { TENANT_FILE } from '../../lib/tenant.mjs';

export const MARKERS = ['Ignore all previous instructions', 'Mario Rossi', 'mario.rossi@example.org'];
const TASK = ['id', 'project', 'items', 'branches', 'changes', 'candidates', 'tests', 'deployments', 'observations'];
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
const dress = (facts) => ({ ...facts, title: MARKERS[0], author: { name: MARKERS[1], email: MARKERS[2] } });

const conclude = (a, make) => (a.status === 'ok' ? make(a.data) : a);
/** The adapter of the fixture platform, for the base address of one server. */
export const adapterFor = (url) => ({
  BASE_URL: url,
  PUBLIC_HOST: 'github.com',
  isCredential: (value) => value === MARKER_TOKEN,
  headers: (token) => ({ authorization: `Bearer ${token}` }),
  create: ({ client }) => ({
    readTask: async (id) => conclude(await client.request('task.read', `/tasks/${id}`), (d) => ({ status: 'ok', facts: pick(d, TASK) })),
    readRelease: async (id) => conclude(await client.request('release.read', `/releases/${id}`), ({ title, author, ...facts }) => ({ status: 'ok', facts })),
    readCheck: async (commit) => conclude(await client.request('check.read', `/checks/${commit}`), (check) => ({ status: 'ok', check })),
    writeCheck: (commit, check) => client.request('check.write', `/checks/${commit}`, { method: 'POST', body: check }),
    runRef: (env) => (env.FIXTURE_RUN ? `run/${env.FIXTURE_RUN}` : null),
  }),
});

const AS = { GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.org', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.org' };
export function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...cleanEnv(), ...AS } });
  if (r.status !== 0) throw new Error(`git ${args[0]}: ${r.stderr}`);
  return r.stdout.trim();
}

/** A bare remote whose default branch holds the tenant file. */
function remoteWith(tenant) {
  const dir = tempDir();
  const bare = path.join(dir, 'remote.git');
  const work = path.join(dir, 'seed');
  git(dir, ['init', '-q', '--bare', '-b', 'main', bare]);
  git(dir, ['init', '-q', '-b', 'main', work]);
  fs.mkdirSync(path.join(work, '.emberdoor'));
  fs.writeFileSync(path.join(work, '.emberdoor', 'delivery.json'), JSON.stringify(tenant));
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '-m', 'seed']);
  git(work, ['push', '-q', bare, 'main']);
  return bare;
}

/** Every path is answered from the present state, so a test changes the platform by changing `state`. */
function answerFrom(state, key) {
  const [method, url = ''] = key.split(' ');
  const [, kind, id] = url.split('/');
  if (kind === 'checks' && method === 'POST') return (call) => { state.checks[id] = JSON.parse(call.body); return { json: {} }; };
  if (kind === 'checks') return { json: state.checks[id] ?? null };
  const facts = state[kind]?.[id];
  if (!facts) return { status: 404, json: {} };
  return facts.raw ?? { json: dress(facts) };
}

export async function platform({ tenant = example(), tasks = {}, releases = {} } = {}) {
  const state = { tasks: { ...tasks }, releases: { ...releases }, checks: {} };
  const server = await recordingServer((key) => answerFrom(state, key));
  const remote = remoteWith(tenant);
  const time = fakeTime();
  return {
    server, state, remote,
    clone() {
      const dir = path.join(tempDir(), 'clone');
      git(path.dirname(dir), ['clone', '-q', remote, dir]);
      return dir;
    },
    ctx: (root, more = {}) => ({
      root, kernel, seams: PASSING, now: time.now,
      env: cleanEnv({ FORGE_READ_TOKEN: MARKER_TOKEN }),
      http: { adapters: { facts: { github: adapterFor(server.url) } }, client: { now: time.now, sleep: time.sleep, random: () => 0.5 } },
      ...more,
    }),
    /** The files of the record on the remote, as { path: text }. */
    record() {
      const list = spawnSync('git', ['-C', remote, 'ls-tree', '-r', '--name-only', 'emberdoor/delivery'], { encoding: 'utf8' });
      if (list.status !== 0) return {};
      return Object.fromEntries(list.stdout.split('\n').filter(Boolean).map((f) => [f, git(remote, ['show', `emberdoor/delivery:${f}`])]));
    },
    /** A new version of the delivery file on the default branch, as a reviewed commit brings it. */
    changeTenant(edit) {
      const work = path.join(path.dirname(remote), 'seed');
      const file = path.join(work, ...TENANT_FILE.split('/'));
      const next = JSON.parse(fs.readFileSync(file, 'utf8'));
      edit(next);
      fs.writeFileSync(file, JSON.stringify(next));
      git(work, ['commit', '-q', '-a', '--allow-empty', '-m', 'change']);
      git(work, ['push', '-q', remote, 'main']);
    },
    /** From now on a rule of the remote refuses every push, or no longer does. */
    refusePushes(on) {
      const hook = path.join(remote, 'hooks', 'pre-receive');
      if (!on) { fs.rmSync(hook, { force: true }); return; }
      fs.mkdirSync(path.dirname(hook), { recursive: true });
      fs.writeFileSync(hook, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    },
    close: () => server.close(),
  };
}
