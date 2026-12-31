/** registers/backups.json (ROADMAP M43): an untried backup is never answered with 0. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkRegister, loadDescriptions } from '../../emberdoor-core/lib/registers.mjs';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLI = path.join(PLUGINS, 'emberdoor-core', 'bin', 'emberdoor.mjs');
const loaded = loadDescriptions({ pluginsDir: PLUGINS, enabled: null });
const ID = 'backups';
const on = '2026-12-24';
const example = loaded.registers.get(ID).d.example[0];
const RECORDS = [example.jobRecord, example.restoreRecord, example.alertRecord, 'backups/directory-plan.md'];
const limit = { infra: { backups: { maxRestoreAgeDays: 90, maxCopyAgeDays: 7 } } };
const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

function project(rows, config = limit) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'backups-'));
  made.push(root);
  fs.mkdirSync(path.join(root, '.emberdoor', 'registers'), { recursive: true });
  fs.mkdirSync(path.join(root, 'backups'));
  for (const f of RECORDS) fs.writeFileSync(path.join(root, f), `invented record: ${f}\n`);
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(config));
  if (rows) fs.writeFileSync(path.join(root, '.emberdoor', 'registers', `${ID}.json`), JSON.stringify({ register: ID, rows }));
  return root;
}
/** The example with some fields changed; undefined removes the field. */
const row = (change = {}) => JSON.parse(JSON.stringify({ ...example, ...change }));
const run = (rows, config) => checkRegister(ID, { root: project(rows, config), loaded, on });
const rulesOf = (r) => [...new Set(r.findings.map((f) => f.rule))].sort();
/** What a project has when it only ever read "succeeded" in the log of the job. */
const onlyJobLog = { id: 'files', what: 'Shared files', kind: 'files', owner: 'Ada Example', lastCopyOn: '2026-12-23', jobRecord: example.jobRecord, protection: 'neither' };

test('M43 box 1: only "succeeded" logs is 1, and the three gaps are named', () => {
  const r = run([onlyJobLog]);
  assert.equal(r.code, 1);
  assert.deepEqual(rulesOf(r), ['alert-never-proven', 'never-restored', 'no-protected-copy']);
});

test('M43 box 2: a restore, a protected copy and an alert that arrived is 0', () => {
  const r = run([row()]);
  assert.deepEqual([r.code, r.findings, r.unmeasured], [0, [], []]);
});

test('M43 box 3: no register, no rows and no age limit are each 2', () => {
  assert.equal(run(null).code, 2);
  assert.equal(run([]).code, 2);
  const unset = run([row()], {});
  assert.equal(unset.code, 2);
  assert.match(unset.unmeasured.join(), /After how many days must a restore be tried again/);
});

test('a backup nobody restored is never 0, whatever else the row says', () => {
  const never = row({ lastRestoreOn: undefined });
  for (const rows of [[never], [row(), { ...never, id: 'second' }]]) {
    assert.equal(run(rows).code, 1);
    assert.ok(rulesOf(run(rows)).includes('never-restored'));
    assert.equal(run(rows, {}).code, 2);
  }
});

test('the log of the job given as the restore or as the alert is a finding', () => {
  assert.deepEqual(rulesOf(run([row({ restoreRecord: example.jobRecord })])), ['job-log-is-not-a-restore']);
  assert.deepEqual(rulesOf(run([row({ alertRecord: example.jobRecord })])), ['job-log-is-not-an-alert']);
});

describe('H4: a job log, a folder, an empty file or an old copy proves nothing', () => {
  const both = (path_) => row({ restoreRecord: path_, alertRecord: path_ });

  test('the job log written another way is still the job log', () => {
    const [folderPart, file] = example.jobRecord.split('/');
    for (const other of [`./${example.jobRecord}`, `${folderPart}//${file}`, `${folderPart}/./${file}`]) {
      assert.deepEqual(rulesOf(run([both(other)])), ['job-log-is-not-a-restore', 'job-log-is-not-an-alert'], other);
    }
  });

  test('a copy of the job log under another name, and a link to it, are the job log', { skip: process.platform === 'win32' }, () => {
    const root = project([row({ restoreRecord: 'backups/copy.txt', alertRecord: 'backups/link.txt' })]);
    fs.writeFileSync(path.join(root, example.jobRecord), 'the job says it succeeded\n');
    fs.writeFileSync(path.join(root, 'backups/copy.txt'), 'the job says it succeeded\n');
    fs.symlinkSync(path.join(root, example.jobRecord), path.join(root, 'backups/link.txt'));
    assert.deepEqual(rulesOf(checkRegister(ID, { root, loaded, on })), ['job-log-is-not-a-restore', 'job-log-is-not-an-alert']);
  });

  test('the log left out of jobRecord and given as both records is not 0', () => {
    assert.equal(run([row({ jobRecord: undefined, restoreRecord: example.jobRecord, alertRecord: example.jobRecord })]).code, 1);
  });

  test('a folder and an empty file are not records', () => {
    assert.deepEqual(rulesOf(run([row({ restoreRecord: 'backups' })])), ['file-missing']);
    const root = project([row()]);
    fs.writeFileSync(path.join(root, example.restoreRecord), '');
    assert.deepEqual(rulesOf(checkRegister(ID, { root, loaded, on })), ['file-missing']);
  });

  test('a backup that stopped years ago is a finding, and with no limit chosen it is 2', () => {
    assert.deepEqual(rulesOf(run([row({ lastCopyOn: '2019-01-01' })])), ['copy-too-old']);
    assert.equal(run([row()], { infra: { backups: { maxRestoreAgeDays: 90 } } }).code, 2);
  });
});

test('a restore that failed, or that nobody looked at, is a finding', () => {
  assert.deepEqual(rulesOf(run([row({ restoreOutcome: 'failed' })])), ['restore-failed']);
  assert.deepEqual(rulesOf(run([row({ restoreOutcome: 'started-only' })])), ['restore-not-looked-at']);
});

test('a restore date with nothing behind it is a finding per missing thing', () => {
  const r = run([row({ restoreOutcome: undefined, restoredTo: undefined, restoredBy: undefined, restoreMinutes: undefined, restoreRecord: undefined })]);
  assert.deepEqual(rulesOf(r), ['restore-without-record']);
  assert.equal(r.findings.length, 5);
});

test('a record that is not in the project is a finding', () => {
  assert.deepEqual(rulesOf(run([row({ restoreRecord: 'backups/gone.txt' })])), ['file-missing']);
});

test('the age limit is the one the project chose, and its day is still inside', () => {
  assert.equal(run([row({ lastRestoreOn: '2026-09-25' })]).code, 0); // 90 days
  assert.deepEqual(rulesOf(run([row({ lastRestoreOn: '2026-09-24' })])), ['restore-too-old']);
});

test('a restore dated in the future, and one done by a program, are refused', () => {
  assert.equal(run([row({ lastRestoreOn: '2027-01-01' })]).code, 1);
  assert.deepEqual(rulesOf(run([row({ restoredBy: 'claude' })])), ['not-a-person']);
});

test('a protected copy says how, and a directory service has a plan', () => {
  assert.deepEqual(rulesOf(run([row({ protectionHow: undefined })])), ['protection-not-explained']);
  assert.deepEqual(rulesOf(run([row({ kind: 'directory-service' })])), ['directory-without-a-plan']);
  assert.equal(run([row({ kind: 'directory-service', directoryPlan: 'backups/directory-plan.md' })]).code, 0);
});

test('the command a person runs gives the same three codes', () => {
  const cli = (rows, config) => spawnSync(process.execPath, [CLI, 'register', 'check', ID, '--plugins-dir', PLUGINS, '--on', on], {
    cwd: project(rows, config), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: '' },
  });
  const clean = cli([row()]);
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  const untried = cli([onlyJobLog]);
  assert.equal(untried.status, 1);
  assert.match(untried.stdout, /never-restored/);
  assert.equal(cli(null).status, 2);
});
