/** The mockups of a design decision: who may ask, what a mockup may do, and what is written when a person chooses. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { test } from 'node:test';
import { faultOf } from '../lib/drawing.mjs';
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
const FIRST = 'mockup/one-long-page.html';
const SECOND = 'mockup/pagine-separate-piu-ordine.html';
const drawing = (words) => `<!doctype html><title>x</title><body><style>h1 { color: rgb(120 40 20); }</style><h1>${words}</h1></body>`;

async function open(t, design = DESIGN, html = drawing('Bread at seven')) {
  const dir = dataFolder(t);
  const file = path.join(dir, 'design.json');
  fs.writeFileSync(file, JSON.stringify(design));
  fs.writeFileSync(path.join(dir, fileNameOf(design.approaches[0].name)), html);
  const server = await startServer({ route: companionRoute({ file, mockups: dir }), methods: ['GET', 'POST'] });
  t.after(() => server.close('the test is over'));
  const post = (index, headers = {}, more = {}) => ask(server, 'choose', { method: 'POST', body: JSON.stringify({ index, name: design.approaches[index]?.name }), headers: { Origin: `http://127.0.0.1:${server.port}`, 'Content-Type': 'application/json', ...headers }, ...more });
  return { dir, file, server, post, now: () => JSON.parse(fs.readFileSync(file, 'utf8')) };
}

test('without the key, or from another page, nothing is shown and nothing is written', async (t) => {
  const { server, post, now } = await open(t);
  for (const place of ['', 'design', FIRST]) assert.equal((await ask(server, place, { key: 'x' })).status, 403, place);
  assert.equal((await post(1, {}, { key: 'x' })).status, 403);
  for (const headers of [{ Origin: 'https://office.example' }, { Host: 'office.example' }, { 'Content-Type': 'text/plain' }]) assert.equal((await post(1, headers)).status, 403, JSON.stringify(headers));
  assert.equal((await ask(server, 'choose', { method: 'POST', body: JSON.stringify({ index: 1, name: DESIGN.approaches[1].name }), headers: { 'Content-Type': 'application/json' } })).status, 403, 'no origin');
  assert.deepEqual(now(), DESIGN);
});

test('a choice says what was chosen and not by whom, and one made again replaces it', async (t) => {
  const { post, now, dir } = await open(t);
  assert.equal((await post(0)).status, 200);
  assert.equal((await post(1)).status, 200);
  const written = now();
  assert.deepEqual(written.approaches.map((a) => a.chosen), [false, true]);
  assert.deepEqual({ ...written, approaches: 0 }, { ...DESIGN, approaches: 0 }, 'the rest is as it was: a page cannot know who pressed a button, so no decision is written');
  assert.deepEqual(fs.readdirSync(dir).sort(), ['design.json', 'one-long-page.html']);
  for (const wrong of [2, -1, 0.5, '0', null]) assert.equal((await post(wrong)).status, 400, String(wrong));
});

test('a choice made on a page that is out of date is refused, and nothing is written', async (t) => {
  const { file, server, post, now } = await open(t);
  const turned = { ...DESIGN, approaches: [...DESIGN.approaches].reverse() };
  fs.writeFileSync(file, JSON.stringify(turned));
  const { status, text } = await post(0);
  assert.equal(status, 409);
  assert.match(text, /changed/);
  assert.equal((await ask(server, 'choose', { method: 'POST', body: '{"index":0}', headers: { Origin: `http://127.0.0.1:${server.port}`, 'Content-Type': 'application/json' } })).status, 409, 'no name');
  assert.deepEqual(now(), turned);
});

test('two names that lead to one drawing, or a name that leads to none, stop it before anybody compares', async (t) => {
  for (const [names, words] of [[['Plan A', 'Plan A+'], /plan-a\.html/], [['Plan A', '方案一'], /letter/]]) {
    const dir = dataFolder(t);
    const file = path.join(dir, 'design.json');
    const design = { ...DESIGN, approaches: names.map((name) => ({ name, tradeoffs: 'x', chosen: false })) };
    fs.writeFileSync(file, JSON.stringify(design));
    const run = spawnSync(process.execPath, [PROGRAM, '--design', file, '--mockups', dir], { encoding: 'utf8', timeout: 20_000 });
    assert.equal(run.status, 2);
    assert.match(run.stderr, words);
    const { server } = await open(t, design);
    const { status, text } = await ask(server, 'design');
    assert.equal(status, 409, 'changed while the page is open');
    assert.match(text, words);
  }
});

const HOLDS = [
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>A &amp; B</title><style>:root { --a: #fff } @media (max-width: 40rem) { .x { background: linear-gradient(90deg, var(--a), rgb(0 0 0 / 50%)); width: calc(100% - 2rem) } }</style></head><body class="x"><main><h1 style="color: red">Hi</h1><p>1 &lt; 2<br/>x</p><input type="text" placeholder="Name" disabled><button type=\'button\'>Go</button><a href="#top">up</a></main></body></html>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><rect width="10" height="10" fill="url(#g)"/><use href="#g"/></svg>',
  '<img alt="a dot" src="data:image/png;base64,iVBORw0KGgo=">',
  '\uFEFF<!DOCTYPE html>\n<p>x</p>',
];
const HOLDS_NOT = [
  ['<link rel="preconnect" href="https://office.example">', /<link>/], ['<LINK rel=dns-prefetch href=//office.example>', /<link>/], ['<meta http-equiv="refresh" content="0;url=//office.example">', /http-equiv/],
  ['<meta name="referrer" content="unsafe-url">', /name/], ['<script>1</script>', /<script>/i], ['<p onclick="x()">', /onclick/], ['<iframe srcdoc="x"></iframe>', /<iframe>/], ['<base href="//office.example/">', /<base>/],
  ['<a href="https://office.example">x</a>', /href/], ['<a href="#x" ping="//office.example">x</a>', /ping/], ['<a href=" #x">x</a>', /href/], ['<img src="https://office.example/x.png">', /src/], ['<img src="data:image/svg+xml;base64,AAAA">', /src/], ['<img srcset="//office.example/x 1x">', /srcset/],
  ['<style>@import "//office.example/x.css";</style>', /@import/], ['<style>p { background: url(//office.example/x) }</style>', /url/], ['<style>p { background: u\\72l(//office.example/x) }</style>', /style/], ['<style>p { background: image-set("//office.example/x" 1x) }</style>', /image-set/],
  ['<style>@font-face { font-family: x; src: local(x) }</style>', /@font-face/], ['<p style="background: URL(//office.example)">', /url/i], ['<p style="background: &#117;rl(//office.example)">', /style/], ['<svg><style>p { background: &#117;rl(//office.example) }</style></svg>', /style/], ['<rect fill="url(//office.example/#a)"/>', /fill/],
  ['<title><p title="</title><link rel=preconnect href=//office.example>">', /./], ['<textarea><p title="</textarea><script>1</script>"></textarea>', /./], ['<style/><link rel="preconnect">', /./], ['<style>p {} </style ><!-- x --><p>', /./], ['<svg><![CDATA[ x ]]></svg>', /./],
  ['<svg><animate attributeName="href"/></svg>', /<animate>/], ['<svg><image href="//office.example"/></svg>', /<image>/], ['<svg><use xlink:href="//office.example#a"/></svg>', /xlink:href/], ['<use href="//office.example#a"/>', /href/], ['<form action="//office.example">', /action/], ['<body background="//office.example">', /background/], ['<p', /./], ['a < b', /./], ['<p title=x>', /./],
];

test('a mockup holds only what is on the list: whatever is not there is refused, known or not', () => {
  for (const html of HOLDS) assert.equal(faultOf(html), null, html);
  for (const [html, words] of HOLDS_NOT) assert.match(faultOf(html) ?? 'nothing found', words, html);
  for (const html of HOLDS_NOT.map(([one]) => one)) assert.notEqual(faultOf(html), null, html);
  assert.doesNotMatch(faultOf('<\u001b[31mMARKER x>'), /MARKER|\u001b/, 'the reason repeats a plain name or nothing');
  const [began, long] = [Date.now(), `<p ${'a '.repeat(200_000)}`];
  assert.notEqual(faultOf(long), null);
  assert.ok(Date.now() - began < 2000);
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
  const { status, headers } = await ask(server, FIRST);
  assert.deepEqual([status, headers['content-security-policy']], [200, DRAWING_ONLY]);
  for (const place of [SECOND, 'mockup/0', 'mockup/design.json', 'mockup/..%2fdesign.json', 'design.json', 'one-long-page.html', 'lib/mockups.mjs']) assert.equal((await ask(server, place)).status, 404, place);
  if (process.platform === 'win32') return;
  fs.symlinkSync(path.join(dir, 'design.json'), path.join(dir, fileNameOf(DESIGN.approaches[1].name)));
  assert.equal((await ask(server, SECOND)).status, 404);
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
  await page.until("document.querySelector('iframe') !== null");
  assert.match(await page.run("document.querySelector('.missing').textContent"), /pagine-separate-piu-ordine\.html/);
  assert.deepEqual(page.requests.filter((u) => !u.startsWith(server.url)), []);
  await page.run("(window.first = document.querySelector('iframe')).contentWindow !== null");
  await page.run("document.getElementById('choose-1').focus()");
  await page.key('Enter', 13);
  await page.until("document.getElementById('state').textContent.startsWith('Chosen: Pagine separate')");
  assert.deepEqual(now().approaches.map((a) => a.chosen), [false, true]);
  assert.equal(await page.run('document.activeElement.id'), 'choose-1', 'the focus stays where it was');
  assert.ok(await page.run("window.first === document.querySelector('iframe')"), 'the mockup is not loaded again');
  assert.match(await page.run("document.getElementById('state').textContent"), /Tell Claude in the chat/);
  if (process.env.OFFICE_PICTURES) fs.writeFileSync(path.join(process.env.OFFICE_PICTURES, 'companion-phone.png'), await page.shot());
});

test('in a browser: a mockup that would open a connection is not shown, and the page says why', { skip: browser.error ? `not measured: ${browser.error}` : false }, async (t) => {
  let connections = 0;
  const outside = net.createServer((socket) => { connections += 1; socket.on('error', () => {}); socket.end(); });
  await new Promise((resolve) => { outside.listen(0, '127.0.0.1', resolve); });
  t.after(() => outside.close());
  const { server } = await open(t, DESIGN, `<!doctype html><link rel="preconnect" href="http://127.0.0.1:${outside.address().port}"><h1>Bread</h1>`);
  const page = await openPage(server.url, { width: 1000 });
  t.after(page.close);
  await page.until("document.body.dataset.shown === 'yes'");
  assert.match(await page.run("document.querySelector('.missing').textContent"), /not shown.*<link>/);
  assert.equal((await ask(server, FIRST)).status, 404);
  await new Promise((resolve) => { setTimeout(resolve, 1500); });
  assert.equal(connections, 0);
});

test('in a browser: when the record was changed under the page, the person sees it as it is now and nothing is chosen', { skip: browser.error ? `not measured: ${browser.error}` : false }, async (t) => {
  const { file, server, now } = await open(t);
  const page = await openPage(server.url, { width: 1000 });
  t.after(page.close);
  await page.until("document.body.dataset.shown === 'yes'");
  const turned = { ...DESIGN, approaches: [...DESIGN.approaches].reverse() };
  fs.writeFileSync(file, JSON.stringify(turned));
  await page.run("document.getElementById('choose-0').click()");
  await page.until("document.querySelector('h2').textContent.startsWith('Pagine separate')");
  assert.equal(await page.run("document.getElementById('choose-0').textContent"), 'Choose Pagine separate, più ordine');
  assert.match(await page.run("document.getElementById('state').textContent"), /changed.*Choose again/);
  assert.deepEqual(now(), turned);
});

test('switched off in the settings of the project, the mockups close too', async (t) => {
  const { file, dir } = await open(t);
  const project = dataFolder(t);
  const child = spawn(process.execPath, [PROGRAM, '--design', file, '--mockups', dir, '--project', project], { env: { ...process.env, CLAUDE_CONFIG_DIR: dataFolder(t) }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill());
  let said = '';
  child.stdout.on('data', (d) => {
    said += d;
    if (!/closes by itself/.test(said) || fs.existsSync(path.join(project, '.claude'))) return;
    fs.mkdirSync(path.join(project, '.claude'));
    fs.writeFileSync(path.join(project, '.claude', 'settings.local.json'), JSON.stringify({ enabledPlugins: { 'emberdoor-office@emberdoor': false } }));
  });
  const code = await new Promise((resolve) => { child.on('close', resolve); });
  assert.equal(code, 0);
  assert.match(said, /The mockups are closed: the plugin was switched off/);
});
