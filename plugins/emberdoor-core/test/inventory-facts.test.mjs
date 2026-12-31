/** `emberdoor inventory facts`: each fact taken from the tree cites an entry of the inventory (M137, REQ-ADOPT-006). */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup } from './scan-helpers.mjs';
import { project, run } from './inventory-helpers.mjs';
import { ensureDirs, writeFact } from '../lib/emberdoor.mjs';

after(cleanup);
const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = { 'package.json': { name: 'x', scripts: { test: 'node --test' } }, 'docs/how it runs.md': 'one\ntwo\n', '.env': 'A=1\n' };

/** A project with an inventory and these facts, each `[title, body, source]`. */
function seeded(facts, { build = true } = {}) {
  const root = project(FILES);
  if (build) assert.equal(run(root, 'build').code, 0);
  ensureDirs(root);
  for (const [title, body, source = 'code'] of facts) writeFact(root, { type: 'convention', scope: 'project', title, body, source, confidence: 'high', tags: [] });
  return root;
}

test('every fact read from the code cites an entry, as a path or a path with its line', () => {
  const root = seeded([
    ['Tests run with node --test', 'Declared in `package.json:1`.'],
    ['The service runs by hand', 'See `docs/how it runs.md:2`.'],
    ['Plain words cite too', 'It is in package.json, first line.'],
    ['Said by a person', 'Nobody wrote it down.', 'conversation'],
  ]);
  const r = run(root, 'facts');
  assert.equal(r.code, 0, r.all);
  assert.match(r.out, /3 facts/);
});

test('a fact with no entry, a file that is not there, or a line past the end is named', () => {
  const root = seeded([
    ['Good', 'From `package.json`.'],
    ['Cites nothing', 'The project uses a queue.'],
    ['Cites a file that is not there', 'From `src/queue.js:4`.'],
    ['Cites a line past the end', 'From `docs/how it runs.md:900`.'],
  ]);
  const r = run(root, 'facts');
  assert.equal(r.code, 1, r.all);
  assert.match(r.out, /fact-0002 .*no entry/);
  assert.match(r.out, /fact-0003 .*no entry/);
  assert.match(r.out, /fact-0004 .*line 900/);
  assert.doesNotMatch(r.out, /fact-0001/);
  assert.doesNotMatch(r.all, /queue/, 'no text of a fact is printed');
});

test('a cited file that is gone since the build was not checked, and a finding still wins', () => {
  const root = seeded([['A', 'From `docs/how it runs.md:1`.']]);
  fs.rmSync(path.join(root, 'docs'), { recursive: true });
  const r = run(root, 'facts');
  assert.equal(r.code, 2, r.all);
  assert.match(r.out, /could not be read now/);
  writeFact(root, { type: 'convention', scope: 'project', title: 'B', body: 'No place.', source: 'code', confidence: 'high', tags: [] });
  assert.equal(run(root, 'facts').code, 1);
});

test('with no inventory, or no fact from the code, nothing was measured', () => {
  assert.equal(run(seeded([['A', 'From `package.json`.']], { build: false }), 'facts').code, 2);
  const none = run(seeded([['A', 'Told.', 'conversation']]), 'facts');
  assert.equal(none.code, 2);
  assert.match(none.err, /no fact/);
});

test('the skill runs the check, and the broker has a line for the inventory in its briefing', () => {
  const read = (p) => fs.readFileSync(path.join(CORE, p), 'utf8');
  const init = read('skills/emberdoor-init/SKILL.md');
  assert.ok(init.indexOf('inventory build') < init.indexOf('memory_write') && init.indexOf('memory_write') < init.indexOf('inventory facts'));
  const shape = /```\n(INVENTORY:[\s\S]*?)```/.exec(read('agents/context-broker.md'))[1];
  assert.match(shape, /^INVENTORY: <used, fresh \| used, out of date: <files> \| not used>$/m);
});
