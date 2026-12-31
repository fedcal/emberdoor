/** check-workstation (ROADMAP M115, REQ-CONS-TECH-070). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
/** A folder with the given files; objects are written as JSON. */
function folder(files) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'check-')));
  made.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}
function run(script, cwd, ...args) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}.mjs`, import.meta.url)), ...args], { cwd, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}

const POLICY = { reportMaxAgeDays: 30, settings: { diskEncryption: 'on', firewall: true, screenLockMinutes: { max: 5 } } };
const REPORT = { savedOn: '2026-12-20', computer: 'laptop', settings: { diskEncryption: 'On', firewall: true, screenLockMinutes: 5 } };
const check = (settings = {}, { on = '2026-12-31', policy = POLICY, report = {} } = {}) => run('check-workstation', folder({ 'r.json': { ...REPORT, settings: { ...REPORT.settings, ...settings }, ...report }, ...(policy ? { 'p.json': policy } : {}) }), '--report', 'r.json', '--policy', 'p.json', '--on', on);

test('each value as the owner asked: 0, and it says that the computer was not looked at', () => {
  const r = check();
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /The computer itself was not looked at/);
});

test('a value that differs is printed with the one wanted', () => {
  const r = check({ firewall: false, screenLockMinutes: 6 });
  assert.equal(r.code, 1);
  assert.match(r.text, /firewall: wanted true, found false/);
  assert.match(r.text, /screenLockMinutes: wanted at most 5, found 6/);
});

test('an old report, no policy and a setting the report leaves out are not measured', () => {
  assert.equal(check({}, { on: '2027-01-19' }).code, 0, 'the last day');
  assert.equal(check({}, { on: '2027-01-20' }).code, 2);
  assert.equal(check({}, { policy: null }).code, 2);
  assert.equal(check({ firewall: undefined }).code, 2);
  assert.equal(check({}, { report: { savedOn: '20/12/2026' } }).code, 2);
  assert.equal(check({}, { policy: { settings: POLICY.settings } }).code, 2);
});

test('it starts no program and opens no connection', () => {
  const [script, frame] = ['../scripts/check-workstation.mjs', '../lib/check-frame.mjs'].map((f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
  const loads = (source) => [...source.matchAll(/^import .* from '(.*)';$/gm)].map((m) => m[1]);
  assert.deepEqual([loads(script), loads(frame)], [['../lib/check-frame.mjs'], ['node:fs']]);
  for (const source of [script, frame]) assert.doesNotMatch(source, /fetch\(|import\(|require\(/);
});
