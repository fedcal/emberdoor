/**
 * A file of `metrics/` named after the date, `metrics/$(date +%F).jsonl`, is judged as that file with a date typed
 * out, where the text of the call shows that `date` can only print one. In doubt it is asked, as a name not known is.
 * The gate is asked; no command here is run.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { makeRoot, mapLimit, runShell, outcome } from './shell-corpus.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { stateName } from '../lib/state-folders.mjs';

const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
const project = (state) => {
  const dir = makeRoot({});
  roots.push(dir);
  if (state !== stateName(dir)) fs.renameSync(path.join(dir, stateName(dir)), path.join(dir, state));
  return dir;
};
const said = async (dir, state, commands) => mapLimit(commands, 6, async (c) => {
  const o = outcome(await runShell(dir, c.replaceAll('S/', `${state}/`)));
  return [o.decision === 'none' ? 'none' : `${o.decision}/${o.rule}`, state, c];
});
const notAs = async (wanted, commands, prepare = () => {}) => {
  const out = [];
  for (const state of STATE_DIRS) {
    const dir = project(state);
    prepare(dir, state);
    out.push(...(await said(dir, state, commands)).filter(([answer]) => answer !== wanted));
  }
  return out;
};

const DATED = [
  'echo "{}" >> S/metrics/$(date +%F).jsonl', 'echo x > "S/metrics/$(date +%Y-%m-%d).jsonl"', "echo x >> S/metrics/run-$(date -u +'%Y%m%dT%H%M%S').jsonl",
  'mkdir -p S/metrics && printf "%s\\n" x >> S/metrics/$(date +"%F").jsonl', 'cd docs; cat a.md >> ../S/metrics/$(date +%s).log',
];
const DOUBT = [
  'echo x > S/metrics/$(date +%D).jsonl', 'echo x > S/metrics/$(date).jsonl', 'echo x > S/metrics/$(date +%F; echo ../decisions).jsonl',
  'echo x > S/metrics/`date +%F`.jsonl', 'echo x > S/metrics/$(date +%F)$X.jsonl', 'echo x > S/metrics/$NAME.jsonl', 'echo x > S/$(date +%F)/$X',
  'date() { echo ../decisions; }; echo x > S/metrics/$(date +%F).jsonl', 'PATH=.; echo x > S/metrics/$(date +%F).jsonl', 'export PATH=.; echo x > S/metrics/$(date +%F).jsonl',
  'alias date=x; echo x > S/metrics/$(date +%F).jsonl', 'printf -v PATH .; echo x > S/metrics/$(date +%F).jsonl', 'source env.sh; echo x > S/metrics/$(date +%F).jsonl',
  '. env.sh; echo x > S/metrics/$(date +%F).jsonl', 'test -v "a[PATH=0]"; echo x > S/metrics/$(date +%F).jsonl', 'cp x bin/date; echo x > S/metrics/$(date +%F).jsonl',
  'ln -s ../decisions.jsonl S/metrics/$(date +%F).jsonl && echo x > S/metrics/$(date +%F).jsonl', 'for f in 1; do echo x > S/metrics/$(date +%F).jsonl; done',
];

test('a date in the name of a file of metrics raises no question', async () => {
  assert.deepEqual(await notAs('none', DATED), []);
  assert.deepEqual(await notAs('none', DATED.slice(0, 2), (dir, state) => fs.mkdirSync(path.join(dir, state, 'metrics'), { recursive: true })), []);
});

test('and where the text does not show what the name can be, it is asked', async () => {
  for (const state of STATE_DIRS) {
    const answers = await said(project(state), state, DOUBT);
    assert.deepEqual(answers.filter(([answer]) => answer === 'none'), []);
  }
});

test('nor with a link in metrics, or metrics as a link: a name there can be another file', async () => {
  const inside = (dir, state) => {
    fs.mkdirSync(path.join(dir, state, 'metrics'), { recursive: true });
    fs.symlinkSync('../decisions.jsonl', path.join(dir, state, 'metrics', '2031-05-05.jsonl'));
  };
  assert.deepEqual((await notAs('none', DATED.slice(0, 2), inside)).length, 2 * STATE_DIRS.length);
  const whole = (dir, state) => { fs.rmSync(path.join(dir, state, 'metrics'), { recursive: true, force: true }); fs.symlinkSync('../.github/workflows', path.join(dir, state, 'metrics')); };
  assert.deepEqual((await notAs('none', DATED.slice(0, 2), whole)).length, 2 * STATE_DIRS.length);
});
