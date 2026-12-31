// M155 · the end-to-end tests run on what was built, by digest, on a stack that is gone after them: REQ-DELIV-031. The container tool of these
// tests is a script, first on PATH: it keeps what it "started" in a folder, and nothing real is started.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

import { STACK_FILE } from '../lib/stack-file.mjs';
import { stack, variableFor } from '../lib/stack.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { generated, stepOf } from './fixtures/pipeline.mjs';
import { EMBERDOOR, cleanEnv, cleanTemps, emberdoor, emberdoorJson, project, tempDir, tenant } from './fixtures/project.mjs';

after(cleanTemps);
const DIGEST = { api: `sha256:${'a'.repeat(64)}`, web: `sha256:${'b'.repeat(64)}` };
const NAME = { api: 'ghcr.io/example/orders-api', web: 'ghcr.io/example/orders-web' };
const image = (id) => `${NAME[id]}@${DIGEST[id]}`;
const GOOD = ['${EMBERDOOR_IMAGE_API}', '${EMBERDOOR_IMAGE_WEB}', 'postgres:17'];

/** What stands in for the container tool. The stack file of these tests is a list of images, one on a line. `mode` breaks one thing. */
const TOOL = `import fs from 'node:fs'; import path from 'node:path';
const [state, mode] = [process.env.STACK_STATE ?? STATE, MODE];
const args = process.argv.slice(2);
fs.appendFileSync(path.join(state, 'calls'), JSON.stringify({ args, names: Object.keys(process.env).sort() }) + '\\n');
const name = args[args.indexOf('--project-name') + 1];
const running = path.join(state, 'running');
const images = () => fs.readFileSync(args[args.indexOf('--file') + 1], 'utf8').split('\\n').filter(Boolean).map((l) => l.replace(/\\$\\{(\\w+)\\}/g, (_, v) => process.env[v] ?? ''));
if (args[0] === 'context') { if (mode === 'no-context') process.exit(1); console.log(mode === 'elsewhere' ? 'ssh://person@build.example.test' : 'unix:///var/run/docker.sock'); }
else if (args.includes('config')) { if (mode === 'unreadable') process.exit(15); console.log(images().join('\\n')); }
else if (args.includes('up')) { fs.mkdirSync(running, { recursive: true }); fs.writeFileSync(path.join(running, name), images().join('\\n')); if (mode === 'no-start') process.exit(1); }
else if (args.includes('down')) { if (mode === 'stays') process.exit(1); fs.rmSync(path.join(running, name), { force: true }); }
else if (args.some((a) => a.startsWith('label='))) {
  if (mode === 'no-answer' && args[0] === 'volume') process.exit(1);
  const mine = args.find((a) => a.startsWith('label=')).split('=').at(-1);
  if (args[0] === 'ps' && fs.existsSync(path.join(running, mine))) console.log('c0ffee');
} else process.exit(64);
`;

function there({ mode = null, images = GOOD, tests = 'process.exit(0)', built = ['api', 'web'], edit = (t) => t } = {}) {
  const [bin, state] = [tempDir('fake-tool-'), tempDir('stack-state-')];
  const script = path.join(bin, 'tool.mjs');
  fs.writeFileSync(script, TOOL.replace('process.env.STACK_STATE ?? STATE', JSON.stringify(state)).replace('MODE]', `${JSON.stringify(mode)}]`));
  if (process.platform === 'win32') fs.writeFileSync(path.join(bin, 'docker.cmd'), `@"${process.execPath}" "${script}" %*\r\n`);
  else fs.writeFileSync(path.join(bin, 'docker'), `#!/bin/sh\nexec '${process.execPath}' '${script}' "$@"\n`, { mode: 0o755 });
  const dir = project(tenant((t) => { t.endToEnd.command = [process.execPath, 'ci/e2e.mjs']; return edit(t) ?? t; }));
  if (images) fs.writeFileSync(path.join(dir, ...STACK_FILE.split('/')), `${images.join('\n')}\n`);
  // The tests of the project say what they saw: the stack that runs, and the variables that they have.
  fs.writeFileSync(path.join(dir, 'ci', 'e2e.mjs'), `import fs from 'node:fs';\nconst running = ${JSON.stringify(path.join(state, 'running'))};\nfs.writeFileSync(${JSON.stringify(path.join(state, 'seen'))}, JSON.stringify({ env: process.env, stacks: Object.fromEntries(fs.readdirSync(running).map((n) => [n, fs.readFileSync(running + '/' + n, 'utf8')])) }));\n${tests}\n`);
  for (const id of built) fs.writeFileSync(path.join(dir, `emberdoor-build-${id}.json`), JSON.stringify({ command: 'build', components: [{ id, digest: DIGEST[id] }] }));
  const PATH = `${bin}${path.delimiter}${process.env.PATH ?? process.env.Path}`;
  const read = (name) => { try { return fs.readFileSync(path.join(state, name), 'utf8'); } catch { return null; } };
  return {
    dir, env: { PATH, Path: PATH, SOME_SECRET: 'MARKER-secret' }, seen: () => JSON.parse(read('seen')),
    calls: () => (read('calls') ?? '').split('\n').filter(Boolean).map((l) => JSON.parse(l)),
    running: () => { try { return fs.readdirSync(path.join(state, 'running')); } catch { return []; } },
  };
}
const go = (x, args = ['--yes']) => emberdoorJson(x.dir, ['stack', ...args], { env: x.env });
const started = (x) => x.calls().filter((c) => c.args.includes('up')).length;
/** On Windows a script cannot stand in for the tool: only a real program is started without a shell. */
const skip = process.platform === 'win32' ? 'a program without a shell is never a .cmd' : false;

describe('the stack starts from digests and is gone after the run (-031)', { skip }, () => {
  test('it starts what the build gave, by digest, runs the tests there, and nothing is left', () => {
    const x = there();
    const r = go(x);
    assert.deepEqual([r.status, r.data?.verdict, r.data?.gone, r.data?.left], [0, 'passed', true, []], r.all);
    assert.deepEqual(r.data.images, [{ component: 'api', image: image('api') }, { component: 'web', image: image('web') }]);
    assert.deepEqual([r.data.others, r.data.notInStack], [['postgres:17'], []]);
    const { stacks, env } = x.seen();
    assert.deepEqual(stacks, { [r.data.name]: [image('api'), image('web'), 'postgres:17'].join('\n') });
    assert.deepEqual([env.EMBERDOOR_IMAGE_API, env.EMBERDOOR_STACK], [image('api'), r.data.name]);
    assert.deepEqual(x.running(), []);
    const up = x.calls().find((c) => c.args.includes('up')).args;
    assert.ok(up.includes('--no-build') && up.includes('--wait'), up.join(' '));
    assert.ok(x.calls().find((c) => c.args.includes('down')).args.includes('--volumes'));
  });

  test('it is gone too when the tests fail, are killed, cannot be run, or when the stack does not start', () => {
    const cases = [
      [{ tests: 'process.exit(3)' }, 1, 'failed', /ended with exit 3/],
      [{ tests: "process.kill(process.pid, 'SIGKILL')" }, 2, 'could-not-measure', /./],
      [{ edit: (t) => { t.endToEnd.command = ['no-such-program-here']; } }, 2, 'could-not-measure', /could not be run/],
      [{ mode: 'no-start' }, 2, 'could-not-measure', /did not start/],
    ];
    for (const [options, exit, verdict, why] of cases) {
      const x = there(options);
      const r = go(x);
      assert.deepEqual([r.status, r.data?.verdict, r.data?.gone], [exit, verdict, true], r.all);
      assert.match(r.data.reason, why);
      assert.deepEqual([started(x), x.running()], [1, []]);
    }
  });

  test('tests that never end are stopped, and the stack is gone', async () => {
    const x = there({ tests: 'setInterval(() => {}, 1000);' });
    const r = await stack({ root: x.dir, kernel, env: { ...process.env, ...x.env }, tell: () => {}, person: { interactive: false }, testsLimitMs: 1500 }, { yes: true });
    assert.deepEqual([r.exitCode, r.gone, x.running()], [2, true, []], r.reason);
    assert.match(r.reason, /did not end in time/);
  });

  test('somebody who stops the run does not leave the stack there', async () => {
    const x = there({ tests: 'setTimeout(() => process.exit(0), 1500);' });
    const child = spawn(process.execPath, [EMBERDOOR, 'delivery', 'stack', '--yes', '--json'], { cwd: x.dir, env: cleanEnv({ EMBERDOOR_PROJECT_DIR: x.dir, ...x.env }), stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    const ended = new Promise((resolve) => { child.on('close', resolve); });
    while (!x.running().length) await new Promise((resolve) => { setTimeout(resolve, 20); });
    child.kill('SIGTERM');
    assert.equal(await ended, 2);
    assert.deepEqual([JSON.parse(out).gone, x.running()], [true, []]);
  });

  test('a stack that stays, or of which nobody knows, is never called gone, also when the tests passed', () => {
    const stays = go(there({ mode: 'stays' }));
    assert.deepEqual([stays.status, stays.data.gone, stays.data.left, stays.data.tests], [2, false, ['container c0ffee'], { exit: 0 }]);
    assert.match(stays.data.reason, /not removed/);
    const silent = go(there({ mode: 'no-answer' }));
    assert.deepEqual([silent.status, silent.data.gone], [2, null]);
  });
});

describe('what would start is looked at first', { skip }, () => {
  test('an image of ours under a tag or with another digest is refused, and so is a stack with none of ours', () => {
    for (const images of [['ghcr.io/example/orders-api:latest', GOOD[1]], [`${NAME.api}@sha256:${'c'.repeat(64)}`, GOOD[1]], ['ghcr.io/example/orders-api', GOOD[1]], ['postgres:17']]) {
      const x = there({ images });
      const r = go(x);
      assert.deepEqual([r.status, r.data.verdict, started(x)], [1, 'refused', 0], r.all);
    }
    assert.match(go(there({ images: ['ghcr.io/example/orders-api:latest'] })).data.reason, /EMBERDOOR_IMAGE_API/);
  });

  test('a short name of our image is ours: the default registry may be left out', () => {
    const edit = (t) => { t.components[0].artifact.name = 'docker.io/example/orders-api'; };
    const short = go(there({ edit, images: ['example/orders-api:1', GOOD[1]] }));
    assert.deepEqual([short.status, short.data.verdict], [1, 'refused'], short.all);
    const same = go(there({ edit, images: [`example/orders-api@${DIGEST.api}`, GOOD[1]] }));
    assert.deepEqual([same.status, same.data.images.length], [0, 2], same.all);
  });

  test('a component that was built and is not in the stack is named; a name that only begins the same is somebody else\'s', () => {
    const r = go(there({ images: [GOOD[0], 'ghcr.io/example/orders-web-tools:1'] }));
    assert.deepEqual([r.status, r.data.notInStack, r.data.others], [0, ['web'], ['ghcr.io/example/orders-web-tools:1']], r.all);
  });

  test('a command that is too long to be shown whole starts nothing, also with --yes', () => {
    const x = there({ edit: (t) => { t.endToEnd.command = ['sh', 'ci/none.sh', ...Array(5).fill('x'.repeat(450))]; } });
    const r = go(x);
    assert.notEqual(r.status, 0, r.all);
    assert.match(r.data.reason, /more than 2000 characters/);
    assert.equal(started(x), 0);
  });

  test('without the digest of a component, the stack file, the command or an answer of the tool nothing starts: exit 2', () => {
    const cases = { built: { built: ['api'] }, file: { images: null }, unreadable: { mode: 'unreadable' }, skipped: { edit: (t) => { t.endToEnd = { skip: true, reason: 'there is no user interface here' }; } } };
    for (const [name, options] of Object.entries(cases)) {
      const x = there(options);
      assert.deepEqual([go(x).status, started(x)], [2, 0], name);
    }
    const outside = there();
    fs.writeFileSync(path.join(path.dirname(outside.dir), 'outside.yaml'), GOOD.join('\n'));
    assert.deepEqual([go(outside, ['--yes', '--file', '../outside.yaml']).status, outside.calls().length], [2, 0]);
  });

  test('nobody there and no --yes: nothing starts; and the tests and the tool never get a credential of this shell', () => {
    const x = there();
    const r = go(x, []);
    assert.deepEqual([r.status, started(x)], [2, 0]);
    assert.match(r.data.reason, /--yes/);
    assert.match(r.err, /ci\/e2e\.mjs/);
    const y = there();
    assert.equal(go(y).status, 0);
    assert.ok(!('SOME_SECRET' in y.seen().env));
    assert.ok(y.calls().every((c) => !c.names.includes('SOME_SECRET')));
  });
});

describe('the generated pipeline', () => {
  const withFile = () => { const dir = project(tenant()); fs.writeFileSync(path.join(dir, ...STACK_FILE.split('/')), GOOD.join('\n')); return dir; };
  test('with a stack file the end-to-end job runs `stack` on what the build kept, and may read the registry and nothing more', () => {
    const { raw: { jobs }, all } = generated((t) => t, { folder: withFile() });
    const job = jobs['end-to-end'];
    assert.deepEqual([job.needs, job.permissions], [['build'], { contents: 'read', packages: 'read' }]);
    assert.match(stepOf(jobs, 'end-to-end', 'tests').run, /delivery stack --yes --json > emberdoor-stack\.json/);
    const ids = job.steps.map((s) => s.id);
    assert.ok(ids.indexOf('sign-in') < ids.indexOf('tests') && ids.indexOf('built') < ids.indexOf('tests') && ids.includes('sign-in'), ids.join());
    assert.doesNotMatch(all, /there is no ci\/end-to-end/);
  });

  test('without one the project starts its own, and the notes say that nothing checked the digests', () => {
    const { raw: { jobs }, all } = generated();
    assert.match(stepOf(jobs, 'end-to-end', 'tests').run, /node ci\/e2e\.mjs/);
    assert.deepEqual(jobs['end-to-end'].permissions, { contents: 'read' });
    assert.match(all, /there is no ci\/end-to-end\.stack\.yaml, so nothing says that these tests run on what was built/);
  });
});

test('the variable of a component', () => { assert.equal(variableFor('order-api-2'), 'EMBERDOOR_IMAGE_ORDER_API_2'); });

describe('where it starts, and from which shell', { skip }, () => {
  const refused = (x, exit, why) => {
    const r = go(x);
    assert.deepEqual([r.status, started(x)], [exit, 0], r.all);
    assert.match(r.data.reason, why);
    assert.ok(!r.all.includes('example.test'), 'the address is not repeated');
  };
  test('a shell that holds a credential of an environment is refused, as in `area`, and the container tool is not asked', () => {
    const x = there({ edit: (t) => { t.environments.find((e) => e.role === 'production').credentials = ['LIVE_TOKEN']; } });
    x.env.LIVE_TOKEN = 'MARKER-live';
    refused(x, 1, /LIVE_TOKEN/);
    assert.equal(x.calls().length, 0);
  });
  test('a server of the container tool that is another machine, by the variable or by the context, is refused before the stack file is read', () => {
    for (const address of ['tcp://build.example.test:2376', 'ssh://person@build.example.test', 'tcp://127.0.0.1:2375']) {
      const x = there();
      x.env.DOCKER_HOST = address;
      refused(x, 1, /another machine, by DOCKER_HOST/);
      assert.equal(x.calls().length, 0);
    }
    const context = there({ mode: 'elsewhere' });
    refused(context, 1, /another machine, by its context/);
    assert.ok(!context.calls().some((c) => c.args.includes('config')));
    refused(there({ mode: 'no-context' }), 2, /where its server is/);
  });
  test('a socket of this machine is used', () => {
    const x = there();
    x.env.DOCKER_HOST = 'unix:///var/run/docker.sock';
    assert.equal(go(x).status, 0);
  });
  test('before the yes it says that the stack file can mount folders of this computer', async () => {
    const x = there();
    const said = [];
    const person = { interactive: true, ask: async () => { said.push('?'); return 'no'; } };
    await stack({ root: x.dir, kernel, env: { ...process.env, ...x.env }, person, tell: (s) => said.push(s) }, {});
    assert.match(said.slice(0, said.indexOf('?')).join('\n'), /can mount folders of this computer/);
  });
});
