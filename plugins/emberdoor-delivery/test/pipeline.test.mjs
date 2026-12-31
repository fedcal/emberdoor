// M155 · the generated pipeline, read and partly run: REQ-DELIV-013, -021, -058, ADR-0009 section 2.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { run } from '../lib/cli.mjs';
import { loadPipelineStacks } from '../lib/data.mjs';
import { pipelineFor } from '../lib/pipeline.mjs';
import { problemsIn } from '../lib/pipeline-rules.mjs';
import { CORE, MARKER_TOKEN, PLUGIN, cleanEnv, cleanTemps, emberdoorJson, project, tempDir, tenant } from './fixtures/project.mjs';
import { AT, MODELS, generated, stepOf } from './fixtures/pipeline.mjs';
import { fakeTime, recordingServer } from './fixtures/server.mjs';
import { kernel } from './fixtures/kernel.mjs';

const servers = [];
after(async () => { for (const s of servers) await s.close(); cleanTemps(); });
const { jobs } = generated().raw;
const all = Object.entries(jobs);
const running = (job) => job.steps.map((s) => s.run ?? '').join('\n');
const takes = (job) => job.steps.filter((s) => s.uses?.startsWith('actions/checkout@')).map((s) => s.with.ref);

describe('what starts it and what it calls (-021, -058)', () => {
  test('no schedule and no model: only a change, a published release and a person start it', () => {
    const { raw, read, text } = generated();
    assert.deepEqual(Object.keys(raw.on).sort(), ['pull_request', 'release', 'workflow_dispatch']);
    assert.deepEqual(problemsIn(read, { tenant: tenant(), models: MODELS, own: true }), []);
    assert.doesNotMatch(text, /cron|schedule:/);
  });
  test('every action is pinned by a whole commit, with its version beside it', () => {
    const { text } = generated();
    const uses = text.split('\n').filter((l) => /^\s*(- )?uses:/.test(l));
    assert.ok(uses.length > 10);
    for (const l of uses) assert.match(l, /@[a-f0-9]{40} # v\d+\.\d+\.\d+$/);
  });
  test('it goes through every step of the cycle, and stops before production', () => {
    assert.deepEqual(Object.keys(jobs).filter((id) => !/rehearse|resume/.test(id)), ['build', 'end-to-end', 'record-build', 'record-release', 'deploy-development', 'functional-development', 'look-development', 'record-development',
      'deploy-acceptance', 'functional-acceptance', 'look-acceptance', 'record-acceptance', 'evidence', 'deploy-production', 'functional-production', 'look-production', 'record-production'].filter((id) => jobs[id]));
    assert.deepEqual(jobs['deploy-production'].needs, ['evidence']);
    assert.match(running(jobs.evidence), /promote --check production .*--before-approval/);
  });
  test('a rehearsal and the end of a halt are started by a person alone, and nothing is rehearsed in production', () => {
    const { raw } = generated();
    const byHand = Object.entries(raw.jobs).filter(([id]) => /rehearse|resume/.test(id));
    for (const [id, j] of byHand) assert.match(j.if, /workflow_dispatch' && inputs\.job == '(rehearse|resume)' && inputs\.environment == '/, id);
    assert.deepEqual(byHand.map(([id]) => id).filter((id) => !id.startsWith('record-')), ['rehearse-acceptance', 'resume-development', 'resume-acceptance', 'resume-production']);
    assert.equal(raw.on.workflow_dispatch.inputs.reason.required, true);
    for (const [id, j] of Object.entries(raw.jobs).filter(([name]) => name.startsWith('resume-'))) assert.doesNotMatch(running(j), /deploy\.mjs/, id);
    assert.equal(raw.jobs['resume-production'].environment, 'production');
  });
  test('where nothing holds production there is no job for it, and the file says so', () => {
    const g = generated((t) => { t.environments.find((e) => e.role === 'production').approval = 'manual'; });
    assert.ok(!Object.keys(g.raw.jobs).some((id) => /production/.test(id)));
    assert.ok(g.raw.jobs.evidence);
    assert.match(g.text, /^# production: nothing holds it/m);
  });
});

describe('who may do what (-013)', () => {
  const recorders = all.filter(([id]) => id.startsWith('record-'));
  test('the job that writes the record is apart, runs no code of the change and holds one token, the one of this repository', () => {
    assert.ok(recorders.length >= 4);
    for (const [id, job] of recorders) {
      assert.deepEqual(takes(job), ['${{ github.event.repository.default_branch }}'], id);
      assert.equal(job.environment, undefined, id);
      assert.doesNotMatch(JSON.stringify(job), /secrets\./, id);
      assert.doesNotMatch(running(job), /deploy\.mjs|npm|mvn|functional\.mjs/, id);
      assert.deepEqual(Object.entries(job.permissions).filter(([, v]) => v === 'write').map(([k]) => k).sort(), ['checks', 'contents', 'statuses'], id);
    }
  });
  test('no other job may write to the repository, and one with the code of the change has no secret and no token in the clone', () => {
    for (const [id, job] of all.filter(([name]) => !name.startsWith('record-'))) {
      assert.notEqual(job.permissions.contents, 'write', id);
      const code = job.steps.find((s) => s.uses?.startsWith('actions/checkout@'));
      assert.equal(code.with['persist-credentials'], false, id);
      if (!/default_branch/.test(code.with.ref)) assert.doesNotMatch(JSON.stringify([job.env, job.environment ?? '', job.steps.filter((s) => s.id !== 'sign-in')]), /secrets\.|github\.token/, id);
    }
  });
  test('the secrets of an environment are named only in the jobs of that environment', () => {
    const names = tenant().environments.map((e) => [e.id, e.credentials ?? []]);
    for (const [environment, credentials] of names) {
      for (const name of credentials) {
        const users = all.filter(([, j]) => JSON.stringify(j).includes(`secrets.${name} `)).map(([, j]) => j.environment);
        assert.ok(users.length && users.every(Boolean), `${environment} ${name}`);
      }
    }
  });

  async function online(isProtected) {
    const rule = (name, id) => ({ name, can_admins_bypass: false, protection_rules: [{ type: 'required_reviewers', prevent_self_review: true, reviewers: [{ type: 'User', reviewer: { id } }] }] });
    const REPO = 'GET /repos/example/orders';
    const server = await recordingServer({ [REPO]: { json: { private: false, full_name: 'example/orders' } }, [`${REPO}/environments/acceptance`]: { json: rule('acceptance', 1001) }, [`${REPO}/environments/production`]: { json: rule('production', 1002) },
      ...(isProtected === null ? {} : { [`${REPO}/branches/main`]: { json: { name: 'main', protected: isProtected } } }) });
    servers.push(server);
    const out = [];
    const status = await run(['check', '--online', '--json'], { root: project(tenant()), kernel, env: { FORGE_READ_TOKEN: MARKER_TOKEN }, out: (s) => out.push(s), errOut: (s) => out.push(s), http: { client: { baseUrl: server.url, random: () => 0 } } });
    return { status, part: JSON.parse(out.join('\n')).capabilities.find((c) => c.id === 'main-branch') };
  }
  test('check --online reports a main branch without protection; one it could not read is not reported as either', async () => {
    const open = await online(false);
    assert.deepEqual([open.status, open.part.finding, open.part.notes[0].code], [1, true, 'main-not-protected']);
    const closed = await online(true);
    assert.deepEqual([closed.status, closed.part.finding], [0, false]);
    const unknown = await online(null);
    assert.deepEqual([unknown.status, unknown.part.state], [2, 'could-not-measure']);
  });
});

describe('Emberdoor at one exact commit (ADR-0009, section 2)', { skip: process.platform === 'win32' && 'the generated job runs on Linux' }, () => {
  const git = (cwd, ...args) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', env: cleanEnv() });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  /** A copy of these two plugins as the public repository, and a runner with node and git and no Claude Code. */
  function runner() {
    const source = tempDir();
    for (const dir of [CORE, PLUGIN]) fs.cpSync(dir, path.join(source, 'plugins', path.basename(dir)), { recursive: true, filter: (f) => !/node_modules|[\\/]test([\\/]|$)/.test(f) });
    git(source, 'init', '--quiet'); git(source, 'add', '-A', '-f'); git(source, 'commit', '--quiet', '-m', 'one');
    const at = git(source, 'rev-parse', 'HEAD');
    const [bin, temp] = [tempDir(), tempDir()];
    fs.symlinkSync(process.execPath, path.join(bin, 'node'));
    const made = generated(undefined, { at });
    const env = { ...cleanEnv(), PATH: `${bin}:/usr/bin:/bin`, RUNNER_TEMP: temp, GITHUB_OUTPUT: path.join(temp, 'output'), EMBERDOOR_AT: made.raw.jobs.build.env.EMBERDOOR_AT, EMBERDOOR_FROM: source, EMBERDOOR_COMMIT: at };
    const sh = (run, more = {}) => spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', run], { cwd: made.folder, env: { ...env, ...more }, encoding: 'utf8', timeout: 60_000 });
    const step = (id, more) => sh(stepOf(made.raw.jobs, 'build', id).run, more);
    return { at, sh, step, home: path.join(temp, 'emberdoor'), folder: made.folder, source };
  }

  test('without a whole commit no pipeline is made: a version nobody chose is not guessed', () => {
    for (const at of [[], ['--at', 'main'], ['--at', AT.slice(0, 12)]]) assert.equal(emberdoorJson(project(tenant()), ['pipeline', ...at]).status, 2);
    assert.equal(stepOf(jobs, 'build', 'emberdoor').env.EMBERDOOR_FROM, 'https://github.com/fedcal/emberdoor');
  });

  test('only the commit of a published version is taken, its name is printed, and nothing of the project is sent', async () => {
    const TAGS = 'GET /repos/fedcal/emberdoor/tags?per_page=100&page=1';
    const release = (tag, more = {}) => ({ [`GET /repos/fedcal/emberdoor/releases/tags/${tag}`]: { json: { tag_name: tag, draft: false, prerelease: false, ...more } } });
    const tags = (...names) => ({ [TAGS]: { json: names.map((name) => ({ name, commit: { sha: AT } })) } });
    const ask = async (routes, more = []) => {
      const server = await recordingServer(routes);
      const out = [];
      const env = { FORGE_READ_TOKEN: MARKER_TOKEN };
      const time = fakeTime();
      const status = await run(['pipeline', '--at', AT, ...more], { root: project(tenant()), kernel, env, out: (s) => out.push(s), errOut: (s) => out.push(s), http: { client: { baseUrl: server.url, now: time.now, sleep: time.sleep } } });
      await server.close();
      assert.ok(server.calls.every((c) => c.authorization === null));
      return [status, out.join('\n')];
    };
    const [good, text] = await ask({ ...tags('v9.9.9'), ...release('v9.9.9') });
    assert.equal(good, 0, text);
    assert.match(text, new RegExp(`# Emberdoor v9\\.9\\.9 is commit ${AT}`));
    const refused = [{ [TAGS]: { json: [] } }, tags('nightly'), tags('v9.9.9'), { ...tags('v9.9.9'), ...release('v9.9.9', { draft: true }) }, { ...tags('v9.9.9'), ...release('v9.9.9', { prerelease: true }) }, { [TAGS]: { status: 500, json: {} } }];
    for (const routes of refused) {
      const [status, said] = await ask(routes);
      assert.equal(status, 2, said);
      assert.doesNotMatch(said, /runs-on/);
    }
    const [mirror, from] = await ask({ ...tags('v9.9.9'), ...release('v9.9.9') }, ['--address', 'https://git.example.org/tools/emberdoor']);
    assert.equal(mirror, 0, from);
    assert.match(from, /EMBERDOOR_FROM: "https:\/\/git\.example\.org\/tools\/emberdoor"/);
    assert.doesNotMatch(from, /github\.com\/fedcal\/emberdoor/);
    for (const bad of ['http://git.example.org/e', 'https://user:secret@git.example.org/e', 'https://git.example.org/e?x=1', '/tmp/e', 'https://git.example.org/../e', 'https://git.example.org/${{ x }}']) assert.equal((await ask({}, ['--address', bad]))[0], 2, bad);
  });

  test('the rule that ADR-0009 asks for fits the ref of the event that deploys to production', () => {
    const deploys = Object.values(jobs).filter((j) => j.environment === 'production' || j.environment?.name === 'production');
    assert.ok(deploys.length > 0);
    for (const j of deploys) assert.match(j.if, /github\.event_name == '(release|workflow_dispatch)'/);
    const adr = fs.readFileSync(new URL('../../../docs/adr/0009-record-and-check-delivery-on-the-users-platforms.md', import.meta.url), 'utf8');
    assert.match(adr, /`refs\/tags\/<tag>`/);
    assert.doesNotMatch(adr, /must accept deployments from the main branch/);
  });

  test('it is fetched, compared and run where there is no Claude Code', () => {
    const r = runner();
    assert.notEqual(r.sh('command -v claude').status, 0);
    const got = r.step('emberdoor');
    assert.equal(got.status, 0, got.stderr);
    fs.mkdirSync(path.join(r.folder, 'backend', 'target'), { recursive: true });
    fs.writeFileSync(path.join(r.folder, 'backend', 'target', 'app.txt'), 'nothing of an environment');
    const ran = r.step('one-build-api');
    assert.equal(ran.status, 0, ran.stderr);
    assert.equal(JSON.parse(fs.readFileSync(path.join(r.folder, 'emberdoor-one-build-api.json'), 'utf8')).verdict, 'none');
  });

  test('a changed, a new or an ignored file, or another commit, stops it with exit 2 before anything of it runs', () => {
    const r = runner();
    const main = path.join(r.home, 'plugins', 'emberdoor-core', 'bin', 'emberdoor.mjs');
    const spoil = {
      changed: () => { const was = fs.readFileSync(main, 'utf8'); fs.appendFileSync(main, '\n// more\n'); return () => fs.writeFileSync(main, was); },
      added: () => { const f = path.join(r.home, 'plugins', 'new.mjs'); fs.writeFileSync(f, ''); return () => fs.rmSync(f); },
      ignored: () => { const f = path.join(r.home, '.git', 'info', 'exclude'); const g = path.join(r.home, 'x.ignored'); fs.appendFileSync(f, '\n*.ignored\n'); fs.writeFileSync(g, ''); return () => fs.rmSync(g); },
    };
    assert.equal(r.step('emberdoor').status, 0);
    for (const [name, change] of Object.entries(spoil)) {
      const undo = change();
      const stopped = r.step('one-build-api');
      assert.equal(stopped.status, 2, `${name}: ${stopped.stderr}`);
      assert.match(stopped.stderr, /a file of Emberdoor was changed/);
      assert.ok(!fs.existsSync(path.join(r.folder, 'emberdoor-one-build-api.json')), name);
      undo();
    }
    assert.equal(r.step('one-build-api', { EMBERDOOR_AT: AT }).status, 2);
    fs.rmSync(r.home, { recursive: true });
    assert.equal(r.step('emberdoor', { EMBERDOOR_AT: AT }).status, 2);
  });
});

test('a value of the delivery file cannot become an expression of the platform or a command of the shell', () => {
  const bad = generated((t) => { t.endToEnd.command = ['node', '${{ secrets.X }}']; });
  assert.equal(bad.status, 1);
  const odd = generated((t) => { t.endToEnd.command = ['node', "a'; echo $(id) `id`"]; });
  assert.ok(stepOf(odd.raw.jobs, 'end-to-end', 'tests').run.includes("node 'a'\\''; echo $(id) `id`'"));
});

test('no job waits for a run of the record that names nothing: a red test of somebody else stops nobody (docs/adr/0009, section 2)', () => {
  const { jobs } = pipelineFor(tenant(), { stacks: loadPipelineStacks().stacks, exists: () => false });
  const waitedFor = new Set(jobs.flatMap((j) => j.needs));
  const records = jobs.filter((j) => j.writesRecord);
  assert.ok(records.some((j) => waitedFor.has(j.id)));
  for (const j of records.filter((r) => waitedFor.has(r.id))) {
    const deciding = j.steps.filter((s) => s.emberdoor?.[0] === 'reconcile' && !s.mayFail);
    assert.equal(deciding.length, 1, j.id);
    assert.ok(['--branch', '--release'].includes(deciding[0].emberdoor[1]), `${j.id}: ${JSON.stringify(deciding[0].emberdoor)}`);
  }
});

describe('the way back in the printed pipeline', () => {
  const job = Object.values(jobs).find((j) => j.steps.some((s) => s.id === 'verify') && j.steps.some((s) => s.id?.startsWith('back-')));
  /** The platform's expression, answered for one state of the steps. */
  const holds = (id, steps, { cancelled = false } = {}) => {
    const text = job.steps.find((s) => s.id === id).if.replace(/^\$\{\{|\}\}$/g, '').replace(/steps\.([a-z0-9-]+)/g, "steps['$1']");
    return new Function('steps', 'always', 'cancelled', `return ${text}`)(steps, () => true, () => cancelled);
  };
  const state = (verify, settled = ['success', '0']) => ({ decide: { outcome: 'success', outputs: { exit: '0' } }, settled: { outcome: settled[0], outputs: { exit: settled[1] } }, verify: { outcome: verify[0], outputs: { exit: verify[1] } } });
  const back = job.steps.filter((s) => s.id?.startsWith('back-') || s.id === 'returned').map((s) => s.id);
  test('it starts at every end of the verification that is not a clean pass, also when the step wrote no exit code or the run was cancelled', () => {
    assert.ok(back.length > 1);
    for (const id of back) {
      for (const end of [['failure', '1'], ['failure', '2'], ['failure', '3'], ['failure', '143'], ['failure', undefined], ['cancelled', undefined], ['skipped', undefined]]) assert.equal(holds(id, state(end), { cancelled: end[0] === 'cancelled' }), true, `${id} ${end}`);
      assert.equal(holds(id, state(['success', '0'])), false, id);
    }
  });
  test('it starts when other digests are there, and never when nobody could see what runs', () => {
    for (const id of back) {
      assert.equal(holds(id, state(['skipped', undefined], ['failure', '1'])), true);
      assert.equal(holds(id, state(['skipped', undefined], ['failure', '2'])), false);
      assert.equal(holds(id, state(['skipped', undefined], ['skipped', undefined])), false);
    }
  });
});
