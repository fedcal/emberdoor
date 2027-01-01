// M91, REQ-MKT-014: the watch compares two dated snapshots. The network is a stand-in here.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareSnapshots, readList, takeSnapshot, watch } from '../../../scripts/market-watch.mjs';
import { readPage } from '../../../scripts/lib/read-page.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const LIST = {
  v: 1, minStars: 500, repositories: ['a/one', 'b/two'], searches: ['rules enforced by hooks'],
  ourSentences: ['rules applied, not suggested'], pages: ['https://example.invalid/hooks.md'],
};
const world = (over = {}) => ({
  repo: (r) => ({ stars: r === 'a/one' ? 10 : 20, forks: 1, pushed: '2026-12-01', licence: 'MIT', archived: false }),
  readme: () => 'A tool that checks things.',
  search: () => [{ name: 'a/one', stars: 10 }, { name: 'c/small', stars: 499 }],
  page: () => '# Hooks\n\n## Stop\n', ...over,
});
const shot = (over, date = '2026-12-31') => takeSnapshot(LIST, world(over), date);

describe('market watch', () => {
  test('two equal snapshots: no change, no trigger, exit 0', async () => {
    const r = compareSnapshots(await shot(), await shot({}, '2027-03-31'), LIST);
    assert.deepEqual([r.exitCode, r.changes, r.triggers], [0, [], []]);
  });

  test('a change in the numbers is listed, and is not a trigger', async () => {
    const r = compareSnapshots(await shot(), await shot({ repo: () => ({ stars: 11, forks: 1, pushed: '2026-12-01', licence: 'MIT', archived: false }) }), LIST);
    assert.equal(r.exitCode, 0);
    assert.ok(r.changes.includes('a/one: stars 10 -> 11'));
  });

  test('the three triggers, each alone, exit 1', async () => {
    const before = await shot();
    for (const [over, says] of [
      [{ search: () => [{ name: 'd/new', stars: 500 }] }, /d\/new.*500 stars/],
      [{ readme: (r) => (r === 'b/two' ? 'Rules **applied**,\nnot suggested.' : '') }, /b\/two.*rules applied, not suggested/],
      [{ page: () => '# Hooks\n\n## Stop\n\n## NewEvent\n' }, /example\.invalid\/hooks\.md.*added: NewEvent/],
    ]) {
      const r = compareSnapshots(before, await shot(over), LIST);
      assert.equal(r.exitCode, 1);
      assert.equal(r.triggers.length, 1);
      assert.match(r.triggers[0], says);
      // Said once: the next watch starts from the new snapshot.
      assert.equal(compareSnapshots(await shot(over), await shot(over), LIST).exitCode, 0);
    }
  });

  test('offline: "not retrieved" for every address, exit 2, and no snapshot replaces the last one', async (t) => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'market-watch-')));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const off = () => { throw new Error('offline'); };
    const said = [];
    const run = (source, date) => { said.length = 0; return watch({ list: LIST, dir, date, source, out: (l) => said.push(l) }); };
    assert.equal(await run({ repo: off, readme: off, search: off, page: off }, '2026-12-31'), 2);
    for (const address of ['a/one', 'b/two', 'rules enforced by hooks', 'https://example.invalid/hooks.md']) assert.ok(said.some((l) => l.includes('not retrieved') && l.includes(address)), address);
    assert.deepEqual(fs.readdirSync(dir), []);

    assert.equal(await run(world(), '2026-12-31'), 2, 'a first snapshot has nothing to be compared with');
    assert.deepEqual(fs.readdirSync(dir), ['2026-12-31.json']);
    assert.equal(await run(world(), '2027-03-31'), 0);
    // One address missing: what was read is compared, a trigger is said, and the result is not "clean".
    assert.equal(await run(world({ page: off }), '2027-06-30'), 2);
    assert.deepEqual(fs.readdirSync(dir), ['2026-12-31.json', '2027-03-31.json']);
  });

  test('a search that finds nothing at all watches nothing: said, exit 2', async () => {
    assert.deepEqual((await shot({ search: () => [] })).missing, ['search "rules enforced by hooks"']);
  });

  test('a snapshot keeps no text of others: hashes, numbers, headings and our own sentences', async () => {
    assert.doesNotMatch(JSON.stringify(await shot()), /A tool that checks things/);
  });

  test('a page is read up to a limit: a longer one, or one that never ends, is not retrieved', async (t) => {
    let sent = 0;
    let cancelled;
    const closed = new Promise((ok) => { cancelled = ok; });
    const server = http.createServer((req, res) => {
      if (req.url === '/short') return res.end('# Città\n');
      if (req.url === '/announced') { res.setHeader('content-length', 5000); return res.end('x'.repeat(5000)); }
      res.on('close', cancelled);
      const more = () => { while (!res.destroyed) { sent += 1000; if (!res.write('x'.repeat(1000))) { res.once('drain', more); return; } } };
      return more();
    });
    await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
    t.after(() => { server.closeAllConnections(); server.close(); });
    const at = (p) => `http://127.0.0.1:${server.address().port}${p}`;
    assert.equal(await readPage(at('/short'), { maxBytes: 4000 }), '# Città\n');
    await assert.rejects(readPage(at('/announced'), { maxBytes: 4000 }), /over 4000 bytes/);
    await assert.rejects(readPage(at('/endless'), { maxBytes: 4000 }), /over 4000 bytes/);
    // The other end learns of the cancel when the system tells it, which takes longer on some. Without one the
    // reader's own limit of 30 seconds closes the page too, so the wait ends well before that.
    const inTime = await Promise.race([closed.then(() => true), new Promise((ok) => { setTimeout(ok, 10_000, false).unref(); })]);
    assert.ok(inTime, 'the reading was cancelled');
    const stopped = sent;
    await new Promise((ok) => { setTimeout(ok, 50); });
    assert.equal(sent, stopped, 'the reading was cancelled');
  });

  test('the list of this repository is usable, and a wrong one is refused', () => {
    const list = readList(path.join(REPO, 'docs', 'growth', 'watchlist.json'));
    assert.ok(list.repositories.length > 5 && list.pages.length > 0 && list.searches.length > 0);
    assert.throws(() => readList(path.join(REPO, 'package.json.missing')));
  });
});
