// Tests for scripts/project-fill.mjs (#226). `gh` is a fake that records every call, so no test
// reads or writes GitHub.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { run, parseArgs } from '../../../scripts/project-fill.mjs';
import { MeasureError } from '../../../scripts/github-roadmap-sync.mjs';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../scripts/project-fill.mjs');
const url = (n) => `https://github.com/o/r/issues/${n}`;
const issue = (number, ...labels) => ({ number, url: url(number), labels: ['roadmap', ...labels].map((name) => ({ name })) });
const select = (name, options) => ({ id: `F_${name}`, name, options: options.map((o) => ({ id: `O_${o}`, name: o })) });
const FIELDS = [select('Phase', ['Phase 1', 'Track E']), select('Priority', ['P0', 'Normal'])];
const WRITE = /^project item-(add|edit)$/;

/** A board and an issue list behind a `gh` look-alike. `fail(args)` makes one call throw. */
function fake({ issues, items = [], fields = FIELDS, totalCount, fail = () => false }) {
  const calls = [];
  const board = new Map(items.map((i) => [i.content.url, { ...i }]));
  const gh = async (args) => {
    calls.push(args);
    if (fail(args)) throw new Error('boom');
    const at = (flag) => args[args.indexOf(flag) + 1];
    const verb = args.slice(0, 2).join(' ');
    if (verb === 'repo view') return JSON.stringify({ nameWithOwner: 'o/r', owner: { login: 'o' } });
    if (verb === 'project view') return JSON.stringify({ id: 'P' });
    if (verb === 'project field-list') return JSON.stringify({ fields, totalCount: fields.length });
    if (verb === 'issue list') return JSON.stringify(issues);
    if (verb === 'project item-list') return JSON.stringify({ items: [...board.values()], totalCount: totalCount ?? board.size });
    if (verb === 'project item-add') {
      const item = { id: `I_${at('--url')}`, content: { url: at('--url') } };
      board.set(at('--url'), item);
      return JSON.stringify(item);
    }
    if (verb === 'project item-edit') {
      const item = [...board.values()].find((i) => i.id === at('--id'));
      const field = fields.find((f) => f.id === at('--field-id'));
      board.set(item.content.url, { ...item, [field.name.toLowerCase()]: field.options.find((o) => o.id === at('--single-select-option-id')).name });
      return '';
    }
    throw new Error(`unexpected gh ${args.join(' ')}`);
  };
  const writes = () => calls.filter((a) => WRITE.test(a.slice(0, 2).join(' ')));
  return { gh, calls, writes, board };
}

const go = async (world, ...argv) => {
  const out = [];
  const code = await run(['36', '--delay', '0', ...argv], { gh: world.gh, log: (l) => out.push(l) });
  return { code, text: out.join('\n') };
};

const ISSUES = [issue(2, 'phase:1'), issue(1, 'track:e', 'priority:p0')];

describe('project-fill', () => {
  test('dry run is the default: it lists the plan and writes nothing', async () => {
    const world = fake({ issues: ISSUES });
    const r = await go(world);
    assert.equal(r.code, 0);
    assert.deepEqual(world.writes(), []);
    assert.match(r.text, /#1 add, Phase = Track E, Priority = P0/);
    assert.match(r.text, /#2 add, Phase = Phase 1, Priority = Normal/);
    assert.match(r.text, /Nothing was written/);
  });
  test('--apply adds and sets, and a second run has nothing to do', async () => {
    const world = fake({ issues: ISSUES });
    assert.equal((await go(world, '--apply')).code, 0);
    assert.equal(world.board.get(url(1)).phase, 'Track E');
    assert.equal(world.board.get(url(2)).priority, 'Normal');
    const before = world.writes().length;
    const again = await go(world, '--apply');
    assert.equal(world.writes().length, before);
    assert.match(again.text, /Nothing to change/);
  });
  test('a value already on the board is never overwritten; a missing one is filled', async () => {
    const world = fake({ issues: ISSUES, items: [
      { id: 'I1', content: { url: url(1) }, phase: 'Phase 1', priority: 'Normal' },
      { id: 'I2', content: { url: url(2) }, priority: 'P0' },
    ] });
    await go(world, '--apply');
    assert.equal(world.writes().length, 1);
    assert.deepEqual([world.board.get(url(1)).phase, world.board.get(url(2)).phase, world.board.get(url(2)).priority], ['Phase 1', 'Phase 1', 'P0']);
  });
  test('a failed write exits 1, names the issue, and a re-run finishes the job', async () => {
    let broken = true;
    const world = fake({ issues: ISSUES, fail: (a) => broken && a[1] === 'item-edit' });
    const r = await go(world, '--apply');
    assert.equal(r.code, 1);
    assert.match(r.text, /FAIL {2}#1/);
    broken = false;
    assert.equal((await go(world, '--apply')).code, 0);
    assert.equal(world.board.get(url(1)).priority, 'P0');
  });
  test('three consecutive failures stop the run', async () => {
    const world = fake({ issues: [1, 2, 3, 4, 5].map((n) => issue(n)), fail: (a) => a[1] === 'item-add' });
    const r = await go(world, '--apply');
    assert.equal(r.code, 1);
    assert.equal(world.writes().length, 3);
  });
  test('a label with no Phase option is reported, not dropped', async () => {
    const r = await go(fake({ issues: [issue(3, 'rev:2z')] }));
    assert.match(r.text, /NO PHASE OPTION[\s\S]*#3 rev:2z/);
  });
  test('a board without the fields, or a truncated list, is "could not measure" and writes nothing', async () => {
    for (const world of [
      fake({ issues: ISSUES, fields: [FIELDS[0]] }),
      fake({ issues: ISSUES, fields: [FIELDS[0], select('Priority', ['P0'])] }),
      fake({ issues: ISSUES, totalCount: 2000 }),
      fake({ issues: Array.from({ length: 3000 }, (_, i) => issue(i + 1)) }),
    ]) {
      await assert.rejects(go(world, '--apply'), MeasureError);
      assert.deepEqual(world.writes(), []);
    }
  });
  test('arguments: the board number is required and unknown flags are refused', () => {
    assert.equal(parseArgs(['36']).apply, false);
    assert.throws(() => parseArgs([]), MeasureError);
    assert.throws(() => parseArgs(['abc']), MeasureError);
    assert.throws(() => parseArgs(['36', '--force']), MeasureError);
    assert.equal(spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' }).status, 2);
  });
});
