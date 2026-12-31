/** The discipline hint (ROADMAP M93, REQ-SP-010): the committed set, the hook that adds the line, and when it stays silent. */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeRoot } from './shell-corpus.mjs';
import { HINT_MAX, PLUGIN, READ, loadRoutes, routeOf, routingHint } from '../lib/discipline-routes.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.join(CORE, '..', '..');
const RUN = path.join(REPO, 'evals', 'discipline-routing', 'run.mjs');
const made = [];
after(() => { for (const r of made) fs.rmSync(r, { recursive: true, force: true }); });
function project(config = {}, enabled = true) {
  const root = makeRoot({ config: { disciplines: { routing: 'on' }, ...config } });
  made.push(root);
  fs.mkdirSync(path.join(root, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: { [`${PLUGIN}@emberdoor`]: enabled } }));
  return root;
}
function said(root, prompt, more = {}) {
  const r = spawnSync(process.execPath, [path.join(CORE, 'hooks', 'prompt-context.mjs')], { input: JSON.stringify({ session_id: 's', cwd: root, hook_event_name: 'UserPromptSubmit', prompt, ...more }), encoding: 'utf8', cwd: root });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}
const BUG = 'The export crashes with an exception when the list is empty';

describe('the committed set', () => {
  test('prints precision and recall with their denominators, the same way twice', () => {
    const [a, b] = [0, 1].map(() => spawnSync(process.execPath, [RUN], { encoding: 'utf8' }));
    assert.equal(a.status, 0, a.stderr);
    assert.match(a.stdout, /^held: 46 requests, precision \d+\/\d+ \([\d.]+%\), recall \d+\/31 \([\d.]+%\)$/m);
    assert.equal(a.stdout, b.stdout);
    assert.match(a.stdout, /^review: 65 requests, precision \d+\/\d+ /m, 'the sentences of the review, which are the ones that count against it');
  });
  test('every route names a skill that ships, and no line is longer than the cap', () => {
    for (const r of loadRoutes()) {
      assert.ok(fs.existsSync(path.join(CORE, '..', PLUGIN, 'skills', r.skill, 'SKILL.md')), r.skill);
      assert.ok(`Emberdoor hint: ${r.why}, so \`${PLUGIN}:${r.skill}\` may fit this request. Ignore this if it does not.`.length <= HINT_MAX, r.skill);
    }
  });
});

describe('the hook', () => {
  test('one line, byte-identical across two runs', () => {
    const root = project();
    const first = said(root, BUG);
    assert.equal(first, said(root, BUG));
    const text = JSON.parse(first).hookSpecificOutput.additionalContext;
    assert.equal(text, 'Emberdoor hint: something does not behave as it should, so `emberdoor-workflow:debug-root-cause` may fit this request. Ignore this if it does not.');
  });
  test('silent: routing off, plugin off, a subagent, no Emberdoor folder, an ordinary request', () => {
    for (const disciplines of [{}, { routing: 'off' }]) assert.equal(said(project({ disciplines }), BUG), '', 'off unless a project turns it on');
    assert.equal(said(project({}, false), BUG), '');
    assert.equal(said(project(), BUG, { agent_id: 'a1' }), '');
    assert.equal(said(project(), 'Rename the variable tmp to total in cart.js'), '');
    const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'no-emberdoor-'));
    made.push(bare);
    assert.equal(said(bare, BUG), '');
  });
});

describe('what is read', () => {
  test('not code, not a slash command, not the far end of a long paste; accents count as letters', () => {
    assert.equal(routeOf('Format this:\n```\nthrow new TypeError("crash")\n```'), null);
    assert.equal(routeOf('/review my branch before the merge'), null);
    assert.equal(routeOf(`${'word '.repeat(READ)} the build is broken`), null);
    assert.equal(routeOf('La pagina dà errore').skill, 'debug-root-cause');
    assert.equal(routeOf('La pagina da\u0300 errore').skill, 'debug-root-cause', 'the accent written as a letter of its own');
    assert.equal(routingHint(BUG, { routing: 'on', enabled: null }), '', 'not known to be enabled');
  });
  test('what a route leaves out is left out: a title that only sounds like a request', () => {
    const lost = loadRoutes().map((r) => ({ ...r, not: [] }));
    for (const p of ['Say that the project is over: this feature is complete', 'Write an error handler that logs each exception', 'Aggiungi un gestore degli errori: genera errore 500 quando manca il file']) {
      assert.notEqual(routeOf(p)?.skill, routeOf(p, lost)?.skill, p);
    }
  });
  test('a hostile prompt takes no time', () => {
    const at = performance.now();
    for (const p of ['add '.repeat(5000), 'why is '.repeat(5000), 'test '.repeat(5000), 'a'.repeat(200000)]) routeOf(p);
    assert.ok(performance.now() - at < 1000);
  });
});
