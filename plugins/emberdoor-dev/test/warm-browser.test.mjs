/**
 * The step of validate.yml that starts the browser once before the tests (scripts/warm-browser.mjs). The first start
 * of a browser on a machine reads hundreds of MiB from its disk, and on a new runner the first tests that start one
 * stood in that time with the limit of the product: run 53247566534 lost three of them at 30 s.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FIRST_START_MS, warm } from '../../../scripts/warm-browser.mjs';
import { findBrowser } from '../skills/check-rendered-page/scripts/browser.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-warm-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** A stand-in browser that answers after `late` ms, and counts how often it was started. */
const STUB = `
import fs from 'node:fs';
import net from 'node:net';
const [count, late] = process.argv.slice(2);
fs.appendFileSync(count, 'x');
const input = new net.Socket({ fd: 3, readable: true, writable: false });
const output = new net.Socket({ fd: 4, readable: false, writable: true });
input.on('data', (d) => {
  for (const text of String(d).split('\\0').filter(Boolean)) {
    const { id, method } = JSON.parse(text);
    setTimeout(() => output.write(JSON.stringify({ id, result: {} }) + '\\0', () => { if (method === 'Browser.close') process.exit(0); }), method === 'Browser.getVersion' ? Number(late) : 0);
  }
});
setInterval(() => {}, 1000);
`;
const stub = path.join(tmp, 'stub.mjs');
fs.writeFileSync(stub, STUB);
const fake = (name, late) => ({ path: process.execPath, prefix: [stub, path.join(tmp, name), String(late)] });
const starts = (name) => fs.readFileSync(path.join(tmp, name), 'utf8').length;

describe('the browser is started once before the tests', () => {
  test('it starts the browser twice, one after the other, and says how long each start took', async () => {
    const r = await warm({ found: fake('two', 300) });
    assert.equal(r.code, 0, r.text);
    assert.equal(starts('two'), 2);
    const [, first, second] = /^first start: (\d+) ms; second start: (\d+) ms$/.exec(r.text) ?? [];
    assert.ok(Number(first) >= 300 && Number(second) >= 300, r.text);
  });
  test('a browser that does not start is exit 2, and is not started again', async () => {
    const r = await warm({ found: fake('never', 60_000), timeoutMs: 500 });
    assert.equal(r.code, 2, r.text);
    assert.match(r.text, /^could not measure: the browser did not start \(Browser\.getVersion: no answer in 500 ms\)/);
    assert.equal(starts('never'), 1);
  });
  test('a machine with no browser is said, and nothing fails: the tests that need one are skipped', async () => {
    const r = await warm({ found: { error: 'no Chromium-family browser found.' } });
    assert.equal(r.code, 0);
    assert.equal(r.text, 'nothing to start: no Chromium-family browser found.');
  });
  test('a system with none of the known browsers ends the step with exit 0, and says so', async () => {
    for (const platform of ['linux', 'darwin', 'win32']) {
      const r = await warm({ found: findBrowser({ platform, env: { PATH: '/usr/bin', PROGRAMFILES: 'C:' }, exists: () => false }) });
      assert.equal(r.code, 0, platform);
      assert.match(r.text, /^nothing to start: no Chromium-family browser found\./, platform);
    }
  });
  test('the step run as a program ends with exit 0 and says so when there is no browser to start', () => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/warm-browser.mjs')], { encoding: 'utf8', timeout: 60_000, env: { ...process.env, EMBERDOOR_BROWSER: path.join(tmp, 'absent') } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^nothing to start: no browser at /);
  });
  test('the first start may take longer than the limit of the product, which stays as it is', () => {
    assert.equal(FIRST_START_MS, 180_000);
    const product = fs.readFileSync(path.join(ROOT, 'plugins/emberdoor-dev/skills/check-rendered-page/scripts/browser.mjs'), 'utf8');
    assert.match(product, /export async function launch\([^)]*timeoutMs = 30_000/);
  });
});

test('validate.yml starts the browser before the tests, on every system', () => {
  const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/validate.yml'), 'utf8').replace(/\r\n/g, '\n');
  const job = yml.slice(yml.indexOf('\n  test:'), yml.indexOf('\n  tests-complete:'));
  const step = job.split(/\n {6}- /).find((s) => s.includes('node scripts/warm-browser.mjs'));
  assert.ok(step, 'no step runs scripts/warm-browser.mjs');
  assert.doesNotMatch(step, /\bif:|continue-on-error/);
  assert.ok(job.indexOf('node scripts/warm-browser.mjs') < job.indexOf('node --test'));
});
