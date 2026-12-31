/** The mockups of a design decision: who may ask, what a mockup may do, and what is written when a person chooses. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { companionRoute, DRAWING_ONLY, fileNameOf, withChoice } from '../lib/mockups.mjs';
import { startServer } from '../lib/server.mjs';
import { browser, openPage } from './browser.mjs';
import { dataFolder, PLUGIN } from './helpers.mjs';
import { ask } from './serve.mjs';

const PROGRAM = path.join(PLUGIN, 'scripts', 'companion.mjs');
const SCHEMA = path.join(PLUGIN, '..', 'emberdoor-core', 'schemas', 'design.v1.schema.json');
const DESIGN = {
  schema: 'design.v1', producedBy: 'design-direction', intent: 'A page for a small bakery', why: 'It has none', size: 'small', goals: ['Opening hours seen at once'], draft: true,
  approaches: [{ name: 'One long page', tradeoffs: 'Quick to read; no room for a shop', chosen: false }, { name: 'Pagine separate, più ordine', tradeoffs: 'Room to grow; one more step', chosen: false }],
  decisions: [{ decision: 'No photos of people', decidedBy: 'human' }],
};
const drawing = (words) => `<!doctype html><title>x</title><body><h1>${words}</h1><script>parent.document.title = 'taken'</script><img src="https://office.example/x.png"></body>`;

async function open(t, design = DESIGN) {
  const dir = dataFolder(t);
  const file = path.join(dir, 'design.json');
  fs.writeFileSync(file, JSON.stringify(design));
  fs.writeFileSync(path.join(dir, fileNameOf(design.approaches[0].name)), drawing('Bread at seven'));
  const server = await startServer({ route: companionRoute({ file, mockups: dir }), methods: ['GET', 'POST'] });
  t.after(() => server.close('the test is over'));
  const post = (index, headers = {}, more = {}) => ask(server, 'choose', { method: 'POST', body: JSON.stringify({ index }), headers: { Origin: `http://127.0.0.1:${server.port}`, 'Content-Type': 'application/json', ...headers }, ...more });
  return { dir, file, server, post, now: () => JSON.parse(fs.readFileSync(file, 'utf8')) };
}

test('without the key, or from another page, nothing is shown and nothing is written', async (t) => {
  const { server, post, now } = await open(t);
  for (const place of ['', 'design', 'mockup/0']) assert.equal((await ask(server, place, { key: 'x' })).status, 403, place);
  assert.equal((await post(1, {}, { key: 'x' })).status, 403);
  for (const headers of [{ Origin: 'https://office.example' }, { Host: 'office.example' }, { 'Content-Type': 'text/plain' }]) assert.equal((await post(1, headers)).status, 403, JSON.stringify(headers));
  assert.equal((await ask(server, 'choose', { method: 'POST', body: '{"index":1}', headers: { 'Content-Type': 'application/json' } })).status, 403, 'no origin');
  assert.deepEqual(now(), DESIGN);
});

test('a choice is written in the record as a decision of a person, and one made again replaces it', async (t) => {
  const { post, now, dir } = await open(t);
  assert.equal((await post(0)).status, 200);
  assert.equal((await post(1)).status, 200);
  const written = now();
  assert.deepEqual(written.approaches.map((a) => a.chosen), [false, true]);
  assert.deepEqual(written.decisions, [DESIGN.decisions[0], { decision: 'Approach "Pagine separate, più ordine" was chosen from its mockup', decidedBy: 'human' }]);
  assert.deepEqual({ ...written, approaches: 0, decisions: 0 }, { ...DESIGN, approaches: 0, decisions: 0 }, 'the rest is as it was');
  assert.deepEqual(fs.readdirSync(dir).sort(), ['design.json', 'one-long-page.html']);
  for (const wrong of [2, -1, 0.5, '0', null]) assert.equal((await post(wrong)).status, 400, String(wrong));
});

test('an approved design is not changed', async (t) => {
  const { post, now } = await open(t, { ...DESIGN, approval: { by: 'the owner', at: '2026-12-30', contentHash: `sha256:${'0'.repeat(64)}` } });
  assert.equal((await post(1)).status, 409);
  assert.deepEqual(now().approaches, DESIGN.approaches);
});

test('the record with a choice is still a design.v1', { skip: fs.existsSync(SCHEMA) ? false : 'not measured: the kernel is not beside this plugin' }, async () => {
  const { validate } = await import('../../emberdoor-core/lib/emberdoor.mjs');
  const result = validate(JSON.parse(fs.readFileSync(SCHEMA, 'utf8')), withChoice(DESIGN, 1));
  assert.deepEqual(Array.isArray(result) ? result : result.errors, []);
});

test('it reads the mockup of an approach and no other file, not even through a link', async (t) => {
  const { dir, server } = await open(t);
  const { status, headers } = await ask(server, 'mockup/0');
  assert.deepEqual([status, headers['content-security-policy']], [200, DRAWING_ONLY]);
  for (const place of ['mockup/1', 'mockup/7', 'mockup/..%2fdesign.json', 'design.json', 'one-long-page.html', 'lib/mockups.mjs']) assert.equal((await ask(server, place)).status, 404, place);
  if (process.platform === 'win32') return;
  fs.symlinkSync(path.join(dir, 'design.json'), path.join(dir, fileNameOf(DESIGN.approaches[1].name)));
  assert.equal((await ask(server, 'mockup/1')).status, 404);
});

test('it starts only on this machine and with a record it can read; otherwise it says why and exits 2', (t) => {
  const dir = dataFolder(t);
  const file = path.join(dir, 'design.json');
  const run = (...args) => spawnSync(process.execPath, [PROGRAM, ...args], { encoding: 'utf8', timeout: 20_000 });
  const said = (r, words) => { assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, words); };
  said(run(), /^Use:/);
  said(run('--design', file, '--mockups', dir), /not there/);
  fs.writeFileSync(file, '{"schema":"plan.v1"}');
  said(run('--design', file, '--mockups', dir), /not a design\.v1 record/);
  fs.writeFileSync(file, JSON.stringify(DESIGN));
  said(run('--design', file, '--mockups', dir, '--host', '0.0.0.0'), /127\.0\.0\.1 only/);
});

test('in a browser: it asks nobody else, a mockup runs nothing, and the keyboard is enough to choose', { skip: browser.error ? `not measured: ${browser.error}` : false }, async (t) => {
  const { server, now } = await open(t);
  const page = await openPage(server.url, { width: 360 });
  t.after(page.close);
  await page.until("document.body.dataset.shown === 'yes'");
  assert.equal(await page.run('document.title'), 'Choose an approach');
  assert.ok(await page.run('document.documentElement.scrollWidth <= innerWidth'));
  assert.match(await page.run("document.querySelector('.missing').textContent"), /pagine-separate-piu-ordine\.html/);
  assert.deepEqual(page.requests.filter((u) => !u.startsWith(server.url)), []);
  await page.run("(window.first = document.querySelector('iframe')).contentWindow !== null");
  await page.run("document.getElementById('choose-1').focus()");
  await page.key('Enter', 13);
  await page.until("document.getElementById('state').textContent.startsWith('Chosen: Pagine separate')");
  assert.deepEqual(now().approaches.map((a) => a.chosen), [false, true]);
  assert.equal(await page.run('document.activeElement.id'), 'choose-1', 'the focus stays where it was');
  assert.ok(await page.run("window.first === document.querySelector('iframe')"), 'the mockup is not loaded again');
  if (process.env.OFFICE_PICTURES) fs.writeFileSync(path.join(process.env.OFFICE_PICTURES, 'companion-phone.png'), await page.shot());
});
