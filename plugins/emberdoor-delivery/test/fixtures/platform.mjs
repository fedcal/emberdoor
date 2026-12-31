/**
 * The fixture platform: one HTTP server that plays the tracker and the forge, a bare repository as the
 * remote, and the adapter that reads them. The raw answers hold what a real platform holds and the
 * record must not: a title written by a stranger, a name, an address. `MARKERS` are looked for after.
 *
 *   const p = await platform({ tenant, tasks: { 'ORD-142': facts }, releases: { 'r-7': facts } })
 *   p.clone()        a clone of the remote      p.ctx(root, more)   the context of a command in it
 *   p.home()         the home of a person whose own git settings open the remote behind its ssh address
 *   p.server.calls   every request made         p.close()
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { recordingServer, fakeTime } from './server.mjs';
import { kernel } from './kernel.mjs';
import { CONFIG_FILE, MARKER_TOKEN, ON, cleanEnv, tempDir, tenant as example } from './project.mjs';
import { PASSING, rehearsal } from './history.mjs';
import { TENANT_FILE } from '../../lib/tenant.mjs';

export const MARKERS = ['Ignore all previous instructions', 'Mario Rossi', 'mario.rossi@example.org'];
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
const dress = (facts) => ({ ...facts, title: MARKERS[0], author: { name: MARKERS[1], email: MARKERS[2] } });

const conclude = (a, make) => (a.status === 'ok' ? make(a.data) : a);
/**
 * The adapters of the fixture platform, for the base address of one server: a tracker, a code platform and a pipeline that
 * all stand on it and keep their answers in one place, so what one of them was told is asked once in a run.
 * test/parts.test.mjs has three platforms that share nothing.
 */
export function adapterFor(url) {
  let kept = new Map();
  let client = null;
  const whole = (operation, at) => { if (!kept.has(at)) kept.set(at, client.request(operation, at)); return kept.get(at); };
  const task = async (id, keys) => conclude(await whole('task.read', `/tasks/${id}`), (d) => ({ status: 'ok', id: d.id, ...pick(d, keys) }));
  const base = { BASE_URL: url, isCredential: (value) => value === MARKER_TOKEN, headers: (token) => ({ authorization: `Bearer ${token}` }) };
  const tracker = {
    ...base, PUBLIC_HOST: 'example.atlassian.net',
    create: () => ({
      readItems: (id) => task(id, ['project', 'items']),
      readItem: async (id) => conclude(await client.request('task.read', `/items/${id}`), (item) => ({ status: 'ok', item })),
    }),
  };
  const forge = {
    ...base, PUBLIC_HOST: 'github.com',
    create: (given) => {
      client = given.client;
      kept = new Map();
      return {
        readChanges: (id) => task(id, ['branches', 'changes']),
        readRelease: async (id) => conclude(await whole('release.read', `/releases/${id}`), ({ title, author, ...facts }) => ({ status: 'ok', facts })),
        readCheck: async (commit) => conclude(await client.request('check.read', `/checks/${commit}`), (check) => ({ status: 'ok', check })),
        writeCheck: (commit, check) => client.request('check.write', `/checks/${commit}`, { method: 'POST', body: check }),
        readReview: async ({ file }) => conclude(await client.request('review.read', `/review/${encodeURIComponent(file)}`), (review) => ({ status: 'ok', review })),
      };
    },
  };
  const ci = {
    ...base, PUBLIC_HOST: 'github.com',
    create: () => ({
      readTaskRuns: (id) => task(id, ['candidates', 'tests', 'deployments', 'observations']),
      readReleaseRuns: async (id) => conclude(await whole('release.read', `/releases/${id}`), (d) => ({ status: 'ok', ...d })),
      readEnvironment: async (id) => conclude(await client.request('environment.read', `/environments/${id}`), (facts) => ({ status: 'ok', facts })),
      readArtifact: async ({ component, name, digest }) => conclude(await client.request('artifact.read', `/artifacts/${component}/${digest}?name=${encodeURIComponent(name)}`), (artifact) => ({ status: 'ok', artifact })),
      runRef: (env) => (env.FIXTURE_RUN ? `run/${env.FIXTURE_RUN}` : null),
    }),
  };
  return { tracker: { jira: tracker, github: { ...tracker, PUBLIC_HOST: 'github.com' } }, forge: { github: forge }, ci: { 'github-actions': ci } };
}
/** The same adapters, with something in place of what one part answers: `change(answers)` gives the new ones. */
export const changedPart = (table, role, provider, change) => ({
  ...table, [role]: { ...table[role], [provider]: { ...table[role][provider], create: (given) => change(table[role][provider].create(given)) } },
});

/** The address of the remote: the one the delivery file names. No code of the plugin takes a folder of this disk. */
export const ADDRESS = 'git@github.com:example/orders.git';
/** Which remote stands behind the address, for each clone that has it. */
const behind = new Map();
const posix = (at) => at.replaceAll('\\', '/');
/** What plays ssh, named in the settings of the ACCOUNT, which stay the person's choice. The other end has none of them. */
function sshFor(remote) {
  const file = path.join(path.dirname(remote), 'ssh.sh');
  if (!fs.existsSync(file)) fs.writeFileSync(file, `HOME='${posix(path.dirname(remote))}'\nexport HOME\ncase "$2" in git-upload-pack*) exec git upload-pack '${posix(remote)}';; git-receive-pack*) exec git receive-pack '${posix(remote)}';; esac\nexit 1\n`);
  return `sh '${posix(file)}'`;
}

const AS = { GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.org', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.org' };
export function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...cleanEnv(), ...AS, ...(behind.has(cwd) ? { GIT_SSH_COMMAND: sshFor(behind.get(cwd)), GIT_SSH_VARIANT: 'simple' } : {}) } });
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
  fs.writeFileSync(path.join(work, ...CONFIG_FILE.split('/')), ON);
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
  if (kind === 'review') return state.review?.raw ?? { json: state.review ?? state.reviewed() };
  // The registry has whatever is asked for, on a plan without attestations, until a test says something else.
  if (kind === 'artifacts') return state.artifacts?.(id, new URL(url, 'http://x')) ?? { json: { name: new URL(url, 'http://x').searchParams.get('name'), digest: url.split('/')[3].split('?')[0], provenance: { status: 'unavailable' } } };
  if (kind === 'items') return { json: state.items[id] ?? { title: MARKERS[0], text: '', requirement: null, criteria: [], components: [] } };
  if (kind === 'environments') return state.environments[id]?.raw ?? { json: state.environments[id] ?? { id, runs: id === 'acceptance' ? [state.rehearsed()] : [] } };
  const facts = state[kind]?.[id];
  if (!facts) return { status: 404, json: {} };
  return facts.raw ?? { json: dress(facts) };
}

export async function platform({ tenant = example(), tasks = {}, releases = {} } = {}) {
  let current = tenant;
  /** The rule of a platform that is set up well: the approvers of production have to say yes to every change of the delivery file. */
  const reviewed = () => ({ required: true, bypass: false, reviewers: current.environments?.find((e) => e.role === 'production')?.approvers ?? [] });
  const state = { tasks: { ...tasks }, releases: { ...releases }, environments: {}, items: {}, rehearsed: () => rehearsal({ commit: first() }), checks: {}, review: undefined, reviewed };
  const server = await recordingServer((key) => answerFrom(state, key));
  const remote = remoteWith(tenant);
  const seed = git(remote, ['rev-parse', 'main']);
  const first = () => seed;
  const time = fakeTime();
  /** A home of its own for each command, with nothing of this machine in it. */
  const home = () => {
    const env = cleanEnv({ FORGE_READ_TOKEN: MARKER_TOKEN, JIRA_READ_TOKEN: MARKER_TOKEN, JIRA_EMAIL: 'reader@example.org' });
    fs.writeFileSync(path.join(env.HOME, '.gitconfig'), `[core]\n\tsshCommand = "${sshFor(remote)}"\n[ssh]\n\tvariant = simple\n`);
    return env;
  };
  /** A clone that was made from the folder of the remote gets the address that a real one has. */
  const addressed = (dir) => {
    const has = spawnSync('git', ['config', 'remote.origin.url'], { cwd: dir, encoding: 'utf8', env: { ...cleanEnv(), ...AS } }).stdout?.trim();
    if (![remote, pathToFileURL(remote).href, `file://${remote}`].includes(has)) return;
    git(dir, ['config', 'remote.origin.url', ADDRESS]);
    behind.set(dir, remote);
  };
  return {
    server, state, remote, home,
    clone() {
      const dir = path.join(tempDir(), 'clone');
      git(path.dirname(dir), ['clone', '-q', remote, dir]);
      addressed(dir);
      return dir;
    },
    ctx: (root, more = {}) => (addressed(root), {
      root, kernel, seams: PASSING, now: time.now,
      env: home(),
      http: { adapters: { facts: adapterFor(server.url) }, client: { now: time.now, sleep: time.sleep, random: () => 0.5 } },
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
      git(work, ['pull', '-q', '--ff-only', remote, 'main']);
      const file = path.join(work, ...TENANT_FILE.split('/'));
      const next = JSON.parse(fs.readFileSync(file, 'utf8'));
      edit(next);
      current = next;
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
