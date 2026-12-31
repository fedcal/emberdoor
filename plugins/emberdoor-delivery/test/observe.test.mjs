// `observe` runs a command that stands in a file of the repository: a person says yes first, and it gets only the variables that are named.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, test } from 'node:test';

import { run } from '../lib/cli.mjs';
import { environmentFor } from '../lib/observe.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps, project } from './fixtures/project.mjs';
import { shellTarget, shellTenant } from './fixtures/shell-target.mjs';

after(cleanTemps);
const D = `sha256:${'a'.repeat(64)}`;

function there(edit) {
  const root = project(shellTenant(edit));
  const target = shellTarget(root);
  target.runs('acceptance', 'api', D);
  target.runs('acceptance', 'web', D);
  // The command of the project leaves a mark, and what it was given.
  fs.writeFileSync(path.join(root, 'ci', 'observe.sh'), 'env > "$TARGET/given"\ncat "$TARGET/$EMBERDOOR_ENVIRONMENT/$EMBERDOOR_COMPONENT"/*\n');
  const given = () => { try { return fs.readFileSync(path.join(target.env.TARGET, 'given'), 'utf8'); } catch { return null; } };
  const ask = async (args, { answer = null, env = {} } = {}) => {
    const [out, err, questions] = [[], [], []];
    const person = { interactive: answer !== null, ask: async (q) => { questions.push(q); return answer; } };
    const exitCode = await run(['observe', 'acceptance', ...args], { root, kernel, person, env: { PATH: process.env.PATH, ...target.env, ...env }, out: (t) => out.push(t), errOut: (t) => err.push(t) });
    return { exitCode, out: out.join('\n'), err: err.join('\n'), questions };
  };
  return { ask, given };
}

describe('observe asks first', () => {
  test('with nobody there and no --yes nothing is run, and that is not measured', async () => {
    const x = there();
    const r = await x.ask(['--json']);
    assert.equal(r.exitCode, 2, r.out);
    assert.equal(JSON.parse(r.out).verdict, 'could-not-measure');
    assert.match(JSON.parse(r.out).reason, /was not run.*--yes/);
    assert.equal(x.given(), null);
  });

  test('a person sees the command and the names of the variables before the question; anything but yes runs nothing', async () => {
    for (const answer of ['', 'no', 'sure']) {
      const x = there();
      const r = await x.ask([], { answer });
      assert.deepEqual([r.exitCode, x.given(), r.questions.length], [2, null, 1], answer);
      assert.match(r.out, /\["sh","ci\/observe\.sh"\]/);
      assert.match(r.out, /TARGET/);
    }
    const x = there();
    const yes = await x.ask([], { answer: 'yes' });
    assert.equal(yes.exitCode, 0, yes.out);
    assert.ok(x.given());
  });

  test('a command that is too long to be shown whole is not run, also with --yes: its end would be hidden from the yes', async () => {
    const long = (n) => there((t) => { t.environments.find((e) => e.id === 'acceptance').commands.observe = ['sh', 'ci/observe.sh', ...Array(n).fill('x'.repeat(400)), 'the end']; });
    for (const how of [[[], { answer: 'yes' }], [['--yes'], {}]]) {
      const x = long(5);
      const r = await x.ask(...how);
      assert.deepEqual([r.exitCode, x.given(), r.questions.length], [2, null, 0], r.out);
      assert.match(r.out, /more than 2000 characters/);
    }
    const x = long(4);
    const r = await x.ask([], { answer: 'yes' });
    assert.ok(x.given(), r.out);
    assert.match(r.out, /"the end"\]/, 'the end is shown');
  });

  test('--yes is for a pipeline: it asks nobody, and still says what it runs, beside the JSON', async () => {
    const x = there();
    const r = await x.ask(['--yes', '--json']);
    assert.deepEqual([r.exitCode, r.questions.length, JSON.parse(r.out).verdict], [0, 0, 'observed'], r.out);
    assert.match(r.err, /ci\/observe\.sh/);
  });

  test('a command that is hidden with characters of the terminal is shown without them', async () => {
    const x = there((t) => { for (const e of t.environments) e.commands.observe = ['sh', 'ci/observe.sh', '\u202Eharmless']; });
    const r = await x.ask([], { answer: 'no' });
    assert.ok(!r.out.includes('\u202E'), r.out);
  });
});

describe('observe gives the command what is named and nothing else', () => {
  test('a secret of the shell that no list names does not reach the command, and no value is shown', async () => {
    const x = there();
    const secret = ['mark', 'er', '-value'].join('');
    const r = await x.ask(['--yes'], { env: { OTHER_TOKEN: secret, HOME: '/home/somebody' } });
    assert.equal(r.exitCode, 0, r.out);
    assert.ok(!x.given().includes(secret));
    assert.match(x.given(), /^HOME=\/home\/somebody$/m);
    assert.match(x.given(), /^EMBERDOOR_ENVIRONMENT=acceptance$/m);
    const named = await x.ask(['--yes'], { env: { TARGET_NOTE: secret } });
    assert.ok(!`${named.out}${named.err}`.includes(secret));
  });

  test('the credentials of that environment go to it, and those of another one do not', () => {
    const env = { PATH: '/bin', Path: 'C:\\bin', ACC_KEY: '1', PROD_KEY: '2', acc_key: '3' };
    assert.deepEqual(environmentFor({ id: 'acceptance', credentials: ['ACC_KEY'] }, { id: 'api' }, env), { PATH: '/bin', Path: 'C:\\bin', ACC_KEY: '1', EMBERDOOR_ENVIRONMENT: 'acceptance', EMBERDOOR_COMPONENT: 'api' });
  });
});
