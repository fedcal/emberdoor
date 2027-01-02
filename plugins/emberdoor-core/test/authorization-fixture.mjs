/**
 * An invented test-authorization around the present moment, and the gate run as Claude Code runs it: a process, a payload on its
 * input, an exit code. Every address belongs to a range kept for documentation (RFC 5737) and nothing is ever started.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';

import { findRuns, mayStart, wholeNames } from '../lib/test-authorization/command-runs.mjs';

const HOOK = fileURLToPath(new URL('../hooks/guard-test-authorization.mjs', import.meta.url));
const HOUR = 3_600_000;
const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

/** `files` is { path: text or an object written as JSON }; `registers` is { id: rows }. */
export function project(files = {}, registers = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-authorization-')));
  made.push(root);
  for (const [rel, body] of [...Object.entries(files), ...Object.entries(registers).map(([id, rows]) => [`.emberdoor/registers/${id}.json`, { register: id, rows }])]) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return root;
}
// One present for the whole file: two rows about the same moment must say the same second.
const NOW = Date.now();
export const at = (hours) => new Date(NOW + hours * HOUR).toISOString().replace(/\.\d+Z$/, 'Z');
const DOCUMENT = 'An invented permission, signed by nobody.\n';
export const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

export const permission = (change = {}) => ({
  id: 'auth-1', client: 'Example Shop', authoriser: 'Ada Example', authoriserRole: 'managing director',
  document: { path: 'docs/permission.txt', sha256: sha256(DOCUMENT) }, signedOn: at(-240).slice(0, 10), validFrom: at(-48), validTo: at(48),
  timeZone: 'UTC', allowedHours: '00:00-24:00', allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
  inScope: ['192.0.2.0/28', 'staging.example.com', 'http://192.0.2.5/shop'], outOfScope: ['address:192.0.2.10'], addresses: ['staging.example.com = 192.0.2.3'], addressesConfirmedBy: 'Ada Example', addressesReply: 'docs/permission.txt',
  allowedActivities: ['network-scanning', 'web-scanning', 'credential-testing', 'exploitation'], haltingCriteria: 'A service stops answering.',
  ownerContact: 'Ada Example', ownerReach: 'ada@example.com', emergencyContact: 'Grace Example', emergencyReach: 'oncall@example.com', testerContact: 'Alan Example', testerReach: 'alan@example.com',
  hosting: 'own', dataHandling: 'Deleted after the report.', state: 'in-force', ...change,
});
export const planned = (activity = 'network-scanning', change = {}) => ({
  id: `test-${activity}`, authorisation: 'auth-1', activity, targets: ['192.0.2.0/29', 'staging.example.com'], startsAt: at(-1), endsAt: at(1), tester: 'Alan Example', state: 'planned', ...change,
});

/** `config` and `overrides` are written beside the registers. `null` in `permissions` or `tests` leaves that register out. */
export function authorizedProject({ permissions = [permission()], tests = [planned()], config = {}, overrides = null, document = DOCUMENT, files = {} } = {}) {
  return project(
    { 'docs/permission.txt': document, '.emberdoor/config.json': config, ...(overrides ? { '.emberdoor/overrides.json': overrides } : {}), ...files },
    { ...(permissions ? { 'test-authorisations': permissions } : {}), ...(tests ? { 'security-tests': tests } : {}) },
  );
}
export const ledger = (root) => {
  const file = path.join(root, '.emberdoor', 'audit', 'actions.jsonl');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
};

/** What the gate answers: { denied, reason }. Anything on stdout, or a deny with no reason, is a broken gate. */
export function gate(root, command, { tool = 'Bash', event = 'PreToolUse', raw = null, env = {} } = {}) {
  const payload = raw ?? JSON.stringify({ session_id: 's-1', hook_event_name: event, tool_name: tool, tool_input: { command }, cwd: root });
  const r = spawnSync(process.execPath, [HOOK], { input: payload, encoding: 'utf8', cwd: root, env: { ...process.env, ...env } });
  if (r.stdout !== '' || ![0, 2].includes(r.status) || (r.status === 2) !== (r.stderr !== '')) throw new Error(`the gate broke its contract: ${JSON.stringify({ status: r.status, stdout: r.stdout, stderr: r.stderr })}`);
  return { denied: r.status === 2, reason: r.stderr };
}

/** Harmless text that makes any command longer than the hook reads whole. */
export const LONG = 'echo a line of text\n'.repeat(3_300);
/**
 * The runs of a command, as the gate finds them. What it finds when it reads a command it must also find when it only looks for
 * names, or the same command passes behind a long text (N31): asked here of every command of every test that uses this.
 */
export function runsIn(command, opts, programs, kernel) {
  if (!mayStart(command, programs)) return [];
  const runs = findRuns(command, opts, programs, kernel);
  if (runs.length) {
    const { names, hidden } = wholeNames(`${LONG}${command}`, programs);
    assert.ok(hidden || names.length, `refused when short, not seen behind a long text: ${command}`);
  }
  return runs;
}
