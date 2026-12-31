/** The page in a real browser without a window. Skipped, and said so, where there is no browser. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { readEvents } from '../lib/record.mjs';
import { apply, emptyOffice, view } from '../lib/office.mjs';
import { projectMark } from '../lib/from-hook.mjs';
import { browser, openPage } from './browser.mjs';
import { dataFolder, hook, payload } from './helpers.mjs';
import { before, projectFolder } from './project-folder.mjs';
import { open } from './serve.mjs';

const skip = browser.error ? `not measured: ${browser.error}` : false;
const PICTURES = process.env.OFFICE_PICTURES;
const TYPES = ['emberdoor-dev:spring-engineer', 'emberdoor-dev:appsec-reviewer', 'emberdoor-quality:test-strategist', 'Explore', 'emberdoor-legal:privacy-engineer'];
const line = (seconds, event, more = {}) => ({ v: 1, ts: before(seconds), event, session_id: 's-1', ...more });
const who = (i) => ({ agent_id: `a-${i}`, agent_type: TYPES[i % TYPES.length] });
const write = (dir, lines) => fs.writeFileSync(path.join(dir, 'events.jsonl'), `${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
const crowd = (count) => [line(40, 'SessionStart'), ...Array.from({ length: count }, (_, i) => i).flatMap((i) => [line(30 - i / 100, 'SubagentStart', who(i)), line(5, 'PreToolUse', { ...who(i), tool_name: 'Bash', tool_use_id: `t-${i}` })])];
const choose = "document.getElementById('session').value = 's-1'; document.getElementById('session').dispatchEvent(new Event('change'))";

const INSTALLED = { plugins: [{ name: 'emberdoor-x', version: '1.0.0', enabled: true, agents: 1, skills: 2, integrity: 'drift', drifted: ['hooks/a.mjs'], hooks: [{ event: 'Stop', script: 'a.mjs', state: 'drift' }] }] };
async function shown(t, { data, project, ...how }) {
  const server = await open(t, { data, project, inventory: async () => INSTALLED });
  const page = await openPage(server.url, how);
  t.after(page.close);
  await page.until('Boolean(document.body.dataset.shown)');
  return { server, page };
}
const picture = async (page, name) => { if (PICTURES) fs.writeFileSync(path.join(PICTURES, `${name}.png`), await page.shot()); };

test('the page asks nobody but this server, and nothing private is in it', { skip }, async (t) => {
  const data = dataFolder(t);
  const project = projectFolder(t);
  write(data, crowd(4).map((l) => ({ ...l, project: projectMark(project), prompt: 'MARKER' })));
  const { server, page } = await shown(t, { data, project });
  await page.run(choose);
  await page.until("document.getElementById('gates').textContent.includes('rm-recursive-force')");
  await page.run("document.getElementById('look').click()");
  await page.until("document.getElementById('installed').textContent.includes('drift: a.mjs')");
  assert.doesNotMatch(await page.run('document.documentElement.outerHTML'), /MARKER/);
  const panels = await page.run("document.getElementById('panels').innerText");
  for (const said of [/rm-recursive-force stopped spring-engineer/, /1,200 in, 340 out, 56,000 from cache \(measured\)/, /cost UNPRICED/, /Context: not measured/, /Lessons to look at: 4/, /Handoff spring-engineer to test-strategist: awaiting-reply/]) assert.match(panels, said);
  assert.match(await page.run("document.getElementById('people').innerText"), /Bash, stopped/, 'a call that a gate stopped has no time');
  assert.ok(page.requests.length >= 8, `${page.requests.length} requests were seen`);
  assert.deepEqual(page.requests.filter((u) => !u.startsWith(server.url)), []);
  assert.deepEqual(page.problems, []);
  await picture(page, 'one-session-desktop');
});

test('the policy stops a request to another place, even if the page tried', { skip }, async (t) => {
  const data = dataFolder(t);
  write(data, crowd(1));
  const { page } = await shown(t, { data });
  assert.equal(await page.run("fetch('https://office.example/').then(() => 'went', () => 'stopped')"), 'stopped');
  assert.match(page.problems.join(), /Content Security Policy/);
});

test('the list says the same as the reducer, and the controls are reached with the keyboard', { skip }, async (t) => {
  const data = dataFolder(t);
  write(data, [...crowd(3), line(2, 'PermissionRequest', { ...who(1), tool_name: 'Bash', waiting_for: 'permission' }), line(1, 'PostToolUseFailure', { ...who(2), tool_name: 'Bash', tool_use_id: 't-2' })]);
  const { page } = await shown(t, { data });
  const rows = await page.run("[...document.querySelectorAll('#people tbody tr')].map((r) => [r.cells[0].textContent, r.cells[2].querySelector('.pose').dataset.pose])");
  assert.equal(rows.length, view(readEvents(data).events.reduce(apply, emptyOffice()), Date.now()).sessions[0].agents.length);
  assert.deepEqual(Object.fromEntries(rows), { 'main conversation': 'idle', 'spring-engineer': 'working', 'appsec-reviewer': 'asked', 'test-strategist': 'blocked' });
  const visited = [];
  for (let i = 0; i < 4; i += 1) { await page.key('Tab', 9); visited.push(await page.run('document.activeElement.id || document.activeElement.className')); }
  assert.deepEqual(visited, ['skip', 'session', 'still', 'look']);
});

test('what is not known of a question is written beside it, and only then', { skip }, async (t) => {
  const data = dataFolder(t);
  write(data, crowd(2));
  const { page } = await shown(t, { data });
  assert.equal(await page.run("document.getElementById('asked').textContent"), '');
  fs.appendFileSync(path.join(data, 'events.jsonl'), `${JSON.stringify(line(0, 'PermissionRequest', { ...who(1), tool_name: 'Bash', waiting_for: 'permission' }))}\n`);
  await page.until("document.getElementById('asked').textContent.startsWith('No event says that you answered')");
  const text = await page.run('document.body.innerText');
  assert.match(text, /asked you at \d\d:\d\d/);
  assert.doesNotMatch(text, /waiting|waits/);
  assert.equal(await page.run("document.getElementById('news').textContent"), 'appsec-reviewer asked for a permission.');
  await picture(page, 'asked-desktop');
});

test('a replay ends where the live view is, and says that it is the past', { skip }, async (t) => {
  const data = dataFolder(t);
  write(data, [line(30, 'SessionStart'), line(29, 'SubagentStart', who(0)), line(20, 'SubagentStop', who(0)), line(19, 'Stop')]);
  const { page } = await shown(t, { data });
  const poses = "[...document.querySelectorAll('#people .pose')].map((p) => p.dataset.pose).join()";
  await page.run(choose);
  const live = await page.run(poses);
  await page.run("(() => { const m = document.getElementById('moment'); m.value = 300; m.dispatchEvent(new Event('input')); })()");
  assert.equal(await page.run(poses), 'idle,working');
  assert.match(await page.run("document.getElementById('state').textContent"), /^Replay of the past/);
  await page.run("document.getElementById('speed').value = '60'; document.getElementById('play').click()");
  await page.until("document.getElementById('play').textContent === 'Replay again'");
  assert.equal(await page.run(poses), live);
});

test('it fits a phone, and does not move when less motion is asked for', { skip }, async (t) => {
  const data = dataFolder(t);
  write(data, crowd(5));
  const { page } = await shown(t, { data, width: 360, motion: 'reduce', scheme: 'dark' });
  assert.ok(await page.run('document.documentElement.scrollWidth <= innerWidth'), 'nothing goes over the side');
  const small = await page.run("[...document.querySelectorAll('button, select, input')].filter((e) => e.offsetParent).filter((e) => e.getBoundingClientRect().height < 24 || e.getBoundingClientRect().width < 24).map((e) => e.id)");
  assert.deepEqual(small, []);
  const drawings = await page.run(`(async () => {
    const seen = [];
    for (let i = 0; i < 9; i += 1) { const now = document.getElementById('office').toDataURL(); if (seen.at(-1) !== now) seen.push(now); await new Promise((r) => setTimeout(r, 90)); }
    return seen.length;
  })()`);
  assert.ok(drawings <= 2, `${drawings} drawings in 0.8 s: at most the words of one new second`);
  await picture(page, 'phone-dark');
});

test('a hook is on the page within two seconds, and a frame with 20 agents is short', { skip }, async (t) => {
  const data = dataFolder(t);
  write(data, crowd(20));
  const { page } = await shown(t, { data });
  const delays = [];
  for (let i = 0; i < 12; i += 1) {
    hook(data, payload('PostToolUse', { ...who(i), tool_name: 'Bash', tool_use_id: `t-${i}` }));
    const { ts } = readEvents(data).events.at(-1);
    await page.until(`document.body.dataset.shown === ${JSON.stringify(ts)}`);
    delays.push(Date.now() - Date.parse(ts));
  }
  await page.run('new Promise((r) => setTimeout(r, 2500))');
  const frames = await page.run("performance.getEntriesByName('office-frame').map((e) => e.duration)");
  const p95 = (list) => [...list].sort((a, b) => a - b)[Math.ceil(list.length * 0.95) - 1];
  t.diagnostic(`${process.platform}: from the hook to the page p95 ${p95(delays)} ms (${delays.length} events); drawing p95 ${p95(frames).toFixed(2)} ms (${frames.length} frames, 21 agents)`);
  assert.ok(p95(delays) <= 2000);
  assert.ok(frames.length >= 8 && p95(frames) <= 16.7);
  const sides = await page.run("[...document.querySelectorAll('.office, .session')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(innerWidth - r.right)]; })");
  for (const [left, right] of sides) assert.ok(left >= 16 && right >= 16, `${left} px at the left, ${right} at the right`);
  await picture(page, 'twenty-agents');
});
