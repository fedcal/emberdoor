// #423: a total recorded by the earlier version is put right by the one command the texts name.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { recordMetric } from '../lib/emberdoor.mjs';
import { ingestUsageFile, readEvents, summarizeUsage } from '../lib/usage.mjs';
import { rebuildUsage } from '../lib/usage-rebuild.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const REPO = path.join(HERE, '..', '..', '..');
const COMMAND = 'emberdoor usage ingest --rebuild <file>...';
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

function project() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-rebuild-'));
  dirs.push(d);
  execFileSync('git', ['init', '-q'], { cwd: d });
  fs.mkdirSync(path.join(d, '.emberdoor'), { recursive: true });
  return d;
}
const metrics = (d) => path.join(d, '.emberdoor', 'metrics');
const cli = (cwd, args) => spawnSync('node', [CLI, ...args], {
  cwd, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: cwd, HOME: cwd },
});
const reply = (session, id, input, output) => JSON.stringify({ type: 'assistant', sessionId: session,
  message: { id, model: 'm', usage: { input_tokens: input, output_tokens: output } } });
const total = (d) => { const t = summarizeUsage(readEvents(d)).total; return [t.input, t.output]; };
/** The store the earlier version left after reading a file twice as it grew: 25/250 where the truth is 15/150. */
function oldStore() {
  const d = project();
  const file = path.join(d, 't.jsonl');
  const readings = [`${reply('s', 'a', 10, 100)}\n`, `${reply('s', 'a', 10, 100)}\n${reply('s', 'b', 5, 50)}\n`];
  fs.writeFileSync(file, readings[1]);
  for (const [at, input, output] of [[0, 10, 100], [1, 15, 150]]) {
    const batch = crypto.createHash('sha256').update(readings[at]).digest('hex').slice(0, 16);
    recordMetric(d, { kind: 'usage', session: 's', model: 'm', source: 'transcript', batch, input, output });
  }
  recordMetric(d, { kind: 'gate_denied', gate: 'kept' });
  return { d, file };
}

describe('counting again from the start', () => {
  test('the texts name one command, and no file to move by hand', () => {
    for (const rel of ['CHANGELOG.md', 'site/src/content/docs/en/reference/token-accounting.md', 'site/src/content/docs/it/reference/token-accounting.md']) {
      const text = fs.readFileSync(path.join(REPO, rel), 'utf8');
      assert.ok(text.includes(COMMAND), rel);
      assert.doesNotMatch(text, /move `\.emberdoor|sposta\s+`\.emberdoor/i, rel);
    }
  });

  test('that command, on an old store, gives the true total and deletes nothing', () => {
    const { d, file } = oldStore();
    assert.deepEqual(total(d), [25, 250]);
    assert.match(cli(d, ['tokens']).stdout, /may be too high/);
    const r = cli(d, [...COMMAND.split(' ').slice(1, -1), file]);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(total(d), [15, 150]);
    const aside = fs.readdirSync(metrics(d)).filter((n) => n.startsWith('aside-'));
    assert.equal(aside.length, 1);
    assert.match(fs.readFileSync(path.join(metrics(d), aside[0], 'events.jsonl'), 'utf8'), /"input":10,/);
    assert.ok(readEvents(d).some((e) => e.gate === 'kept'), 'gate events stay');
    assert.doesNotMatch(cli(d, ['tokens']).stdout, /may be too high/);
    assert.equal(cli(d, ['usage', 'ingest', file]).status, 0);
    assert.deepEqual(total(d), [15, 150]);
  });

  test('a recorded session that is in none of the files stops it, with what would be lost', () => {
    const { d, file } = oldStore();
    recordMetric(d, { kind: 'usage', session: 'gone', model: 'm', source: 'transcript', batch: 'cccc', input: 7, output: 70 });
    const r = cli(d, ['usage', 'ingest', '--rebuild', file]);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /gone \(in 7, out 70\)/);
    assert.deepEqual(total(d), [32, 320]);
    assert.ok(!fs.readdirSync(metrics(d)).some((n) => n.startsWith('aside-')));
    assert.equal(cli(d, ['usage', 'ingest', '--rebuild']).status, 2);
    assert.equal(cli(d, ['usage', 'ingest', '--rebuild', 'missing.jsonl']).status, 2);
  });

  test('one old reading alone raises no warning', () => {
    const d = project();
    recordMetric(d, { kind: 'usage', session: 's', model: 'm', source: 'transcript', batch: 'aaaa', input: 1, output: 1 });
    assert.doesNotMatch(cli(d, ['tokens']).stdout, /may be too high/);
  });

  test('lines with neither id nor uuid are counted for each file', () => {
    const d = project();
    for (const session of ['one', 'two']) {
      const file = path.join(d, `${session}.jsonl`);
      fs.writeFileSync(file, `${reply(session, undefined, 1, 1)}\n`);
      ingestUsageFile(d, file);
    }
    assert.deepEqual(total(d), [2, 2]);
  });
});

describe('what a rebuild refuses, and two at once', () => {
  const lock = (d) => path.join(metrics(d), 'rebuild.lock');

  test('a recorded subagent file that is not among the files is named and stops it', () => {
    const d = project();
    const main = path.join(d, 's.jsonl');
    const sub = path.join(d, 's', 'subagents', 'agent-a.jsonl');
    fs.mkdirSync(path.dirname(sub), { recursive: true });
    fs.writeFileSync(main, `${reply('s', 'a', 10, 100)}\n`);
    fs.writeFileSync(sub, `${reply('s', 'z', 3, 30)}\n`);
    ingestUsageFile(d, main);
    ingestUsageFile(d, sub);
    const before = total(d);
    const r = cli(d, ['usage', 'ingest', '--rebuild', main]);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /agent-a\.jsonl/);
    assert.deepEqual(total(d), before);
    assert.equal(cli(d, ['usage', 'ingest', '--rebuild', main, sub]).status, 0);
    assert.deepEqual(total(d), before);
  });

  test('a reading that no file holds stops it unless the loss is accepted', () => {
    const { d, file } = oldStore();
    recordMetric(d, { kind: 'usage', session: 's', model: 'm', source: 'transcript', batch: 'dddd', input: 9, output: 9 });
    const r = cli(d, ['usage', 'ingest', '--rebuild', file]);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /none of the files holds.*--accept-loss/);
    assert.equal(cli(d, ['usage', 'ingest', '--rebuild', '--accept-loss', file]).status, 0);
    assert.deepEqual(total(d), [15, 150]);
  });

  test('a second one is refused while the first runs; a lock of a dead process is taken over', () => {
    const { d, file } = oldStore();
    fs.writeFileSync(lock(d), `${process.pid}\n`);
    for (const args of [['usage', 'ingest', '--rebuild', file], ['usage', 'ingest', file]]) {
      const r = cli(d, args);
      assert.equal(r.status, 2, args.join(' '));
      assert.match(r.stderr, new RegExp(`process ${process.pid}`));
    }
    assert.match(cli(d, ['tokens']).stdout, /incomplete/);
    const dead = spawnSync('node', ['-e', '']).pid;
    fs.writeFileSync(lock(d), `${dead}\n`);
    assert.match(cli(d, ['tokens']).stdout, /incomplete/);
    assert.equal(cli(d, ['usage', 'ingest', '--rebuild', file]).status, 0);
    assert.ok(!fs.existsSync(lock(d)));
    assert.doesNotMatch(cli(d, ['tokens']).stdout, /incomplete/);
  });

  test('a run after a crashed one, given fewer files, is refused and the totals stay marked incomplete', (t) => {
    const d = project();
    const files = ['one', 'two'].map((session, i) => {
      const file = path.join(d, `${session}.jsonl`);
      fs.writeFileSync(file, `${reply(session, session, i + 1, 10 * (i + 1))}\n`);
      ingestUsageFile(d, file);
      return file;
    });
    const before = total(d);
    // Cut short after the records were moved and the first file counted: the third read of the second fails.
    const read = fs.readFileSync;
    let reads = 0;
    const cut = t.mock.method(fs, 'readFileSync', (file, ...rest) => {
      if (file === files[1] && ++reads === 3) throw new Error('cut short');
      return read(file, ...rest);
    });
    assert.throws(() => rebuildUsage(d, files), /cut short/);
    cut.mock.restore();
    assert.deepEqual(total(d), [1, 10]);
    const dead = spawnSync('node', ['-e', '']).pid;
    fs.writeFileSync(lock(d), fs.readFileSync(lock(d), 'utf8').replace(/^\d+/, String(dead)));
    for (const attempt of [1, 2]) {
      const r = cli(d, ['usage', 'ingest', '--rebuild', files[0]]);
      assert.equal(r.status, 2, `attempt ${attempt}`);
      assert.match(r.stderr, /two \(in 2, out 20\)/);
      assert.match(cli(d, ['tokens']).stdout, /incomplete/);
    }
    const r = cli(d, ['usage', 'ingest', '--rebuild', ...files]);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(total(d), before);
    assert.ok(!fs.existsSync(lock(d)));
  });
});
