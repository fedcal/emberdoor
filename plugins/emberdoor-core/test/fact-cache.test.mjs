// M102: a large memory is parsed once and kept in scratch. What is read back is always what the files say.
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { spawnSync } from './bounded-spawn.mjs';
import { PLUGIN, cleanUp, project, temp } from './fixtures/orchestration.mjs';
import { activeFacts, ensureDirs, listFacts, paths, stringifyFrontmatter, writeFact } from '../lib/emberdoor.mjs';
import { KEEP_FROM } from '../lib/fact-cache.mjs';

after(cleanUp);

const LARGE = KEEP_FROM + 10;
const TWO_SECONDS_AGO = () => new Date(Date.now() - 2000);
const id = (n) => `fact-${String(n).padStart(4, '0')}`;
const source = (n, more = {}) => stringifyFrontmatter({ schema: 'fact.v1', producedBy: 't', id: id(n), type: 'convention', scope: 'project', title: `Rule ${n}`, tags: [`t${n}`], confidence: 'medium', source: 't', created: '2026-12-01', expires: null, supersedes: null, ...more }, `Body ${n}`);
const file = (root, n) => path.join(paths(root).facts, `${id(n)}.md`);
const cache = (root) => path.join(paths(root).scratch, 'facts-cache.json');
function memory(count) {
  const root = project();
  ensureDirs(root);
  for (let n = 1; n <= count; n += 1) fs.writeFileSync(file(root, n), source(n));
  return root;
}
/** What a new process reads: this one keeps the parsed facts of a folder it has seen. */
const LIB = JSON.stringify(new URL('../lib/emberdoor.mjs', import.meta.url).href);
const asNew = (root) => JSON.parse(spawnSync(process.execPath, ['--input-type=module', '-e', `import { listFacts } from ${LIB}; console.log(JSON.stringify(listFacts(process.argv[1]).map((f) => [f.id, f.title])))`, root], { encoding: 'utf8' }).stdout);
const titles = (root) => new Map(asNew(root));

let big;
before(async () => {
  big = memory(LARGE);
  await new Promise((r) => { setTimeout(r, 120); }); // past the moment in which a file just written is not kept
  asNew(big);
});

test('a small memory stores nothing, a large one stores its parsed facts in a folder git ignores', () => {
  const small = memory(3);
  asNew(small);
  assert.ok(!fs.existsSync(cache(small)));
  assert.equal(JSON.parse(fs.readFileSync(cache(big), 'utf8')).facts.length, LARGE);
  assert.equal(fs.readFileSync(path.join(paths(big).scratch, '.gitignore'), 'utf8'), '*\n');
  assert.equal(titles(big).size, LARGE);
});

test('an edit in place is seen at once, by a new process and by this one, also when size and date are kept', () => {
  assert.equal(listFacts(big).length, LARGE);
  const st = fs.statSync(file(big, 7));
  fs.writeFileSync(file(big, 7), source(7).replace('Rule 7', 'Role 7'));
  fs.utimesSync(file(big, 7), st.atime, st.mtime);
  assert.equal(fs.statSync(file(big, 7)).size, st.size);
  assert.equal(titles(big).get(id(7)), 'Role 7');
  assert.equal(listFacts(big).find((f) => f.id === id(7)).title, 'Role 7');
});

test('a deleted fact is gone from the answer and from the stored cache', () => {
  assert.ok(fs.readFileSync(cache(big), 'utf8').includes('Body 9'));
  const before9 = fs.readFileSync(cache(big), 'utf8').match(/Rule 9"/g).length;
  fs.rmSync(file(big, 9));
  assert.equal(titles(big).has(id(9)), false);
  assert.equal(before9, 1);
  assert.equal(fs.readFileSync(cache(big), 'utf8').match(/Rule 9"/g), null);
});

test('a memory that shrinks under the limit leaves no cache behind', () => {
  const root = memory(KEEP_FROM);
  for (let n = 1; n <= KEEP_FROM; n += 1) fs.utimesSync(file(root, n), TWO_SECONDS_AGO(), TWO_SECONDS_AGO());
  asNew(root);
  fs.rmSync(file(root, 1));
  assert.equal(titles(root).size, KEEP_FROM - 1);
  assert.ok(!fs.existsSync(cache(root)));
});

test('a caller that changes a fact it was given does not change the next answer', () => {
  const f = listFacts(big).find((x) => x.id === id(3));
  f.title = 'Changed'; f.tags.push('x');
  const again = listFacts(big).find((x) => x.id === id(3));
  assert.deepEqual([again.title, again.tags], ['Rule 3', ['t3']]);
});

test('a cache that came with the project, a broken one and one that is a link are not believed', () => {
  const clone = temp('clone');
  fs.cpSync(big, clone, { recursive: true });
  const poisoned = JSON.parse(fs.readFileSync(cache(clone), 'utf8'));
  fs.writeFileSync(cache(clone), JSON.stringify({ ...poisoned, facts: poisoned.facts.map(([n, sig, f]) => [n, sig, { ...f, title: 'Planted' }]) }));
  assert.ok(![...titles(clone).values()].includes('Planted'));
  for (const broken of ['{', '[]', '{"version":1}', '{"version":1,"facts":[["fact-0001.md","x",null]]}']) {
    fs.writeFileSync(cache(clone), broken);
    assert.equal(titles(clone).get(id(1)), 'Rule 1', broken);
  }
  const outside = path.join(temp('outside'), 'c.json');
  fs.writeFileSync(outside, 'mine');
  fs.rmSync(cache(clone));
  fs.symlinkSync(outside, cache(clone));
  assert.equal(titles(clone).get(id(1)), 'Rule 1');
  assert.equal(fs.readFileSync(outside, 'utf8'), 'mine');
});

test('a fact file that is a link out of the project is refused as before, whatever the cache holds', () => {
  const out = path.join(temp('outside'), 'fact.md');
  fs.writeFileSync(out, source(11, { title: 'From outside' }));
  fs.rmSync(file(big, 11));
  fs.symlinkSync(out, file(big, 11));
  assert.equal(titles(big).has(id(11)), false);
  fs.rmSync(file(big, 11));
});

test('writes to a large memory still find the same title and the same text, and take the next id', () => {
  const root = memory(KEEP_FROM);
  assert.equal(writeFact(root, { title: 'rule  5', body: 'body 5', type: 'convention' }).action, 'unchanged');
  const updated = writeFact(root, { title: 'Rule 5', body: 'Now different', type: 'convention' });
  assert.deepEqual([updated.action, updated.id, updated.supersedes], ['updated', id(KEEP_FROM + 1), id(5)]);
  assert.equal(writeFact(root, { title: 'New', body: 'b', type: 'convention' }).id, id(KEEP_FROM + 2));
  assert.equal(activeFacts(root).length, KEEP_FROM + 1);
});

test('eight processes that write and read a large memory at once lose no fact and share no id', async () => {
  const root = memory(KEEP_FROM);
  for (let n = 1; n <= KEEP_FROM; n += 1) fs.utimesSync(file(root, n), TWO_SECONDS_AGO(), TWO_SECONDS_AGO());
  const script = `import { listFacts, writeFact } from ${LIB}; for (let i = 0; i < 4; i += 1) { writeFact(process.argv[1], { title: process.argv[2] + ' ' + i, body: 'b', type: 'convention' }); listFacts(process.argv[1]); }`;
  const codes = await Promise.all(Array.from({ length: 8 }, (_, i) => new Promise((done) => { spawn(process.execPath, ['--input-type=module', '-e', script, root, `writer ${i}`], { stdio: 'inherit' }).on('close', done); })));
  assert.deepEqual(codes, Array(8).fill(0));
  const all = asNew(root);
  assert.equal(all.length, KEEP_FROM + 32);
  assert.equal(new Set(all.map(([x]) => x)).size, KEEP_FROM + 32);
});

test('a search with no match reads the memory once', () => {
  const handler = fs.readFileSync(path.join(PLUGIN, 'mcp', 'server.mjs'), 'utf8').match(/ {2}memory_search\([\s\S]*?\n {2}\},/)[0];
  assert.equal(handler.match(/activeFacts\(/g).length, 1);
  assert.match(handler, /among: facts/);
});
