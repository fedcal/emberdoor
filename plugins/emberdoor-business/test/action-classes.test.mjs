/** action-ledger: the class and target it records for the less common ways of acting on the outside. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const HOOK = fileURLToPath(new URL('../hooks/action-ledger.mjs', import.meta.url));
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

/** Run the hook on one Bash command and return the class and target of the row, or null for no row. */
function row(command) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-'));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.emberdoor'));
  const r = spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: root, hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command }, tool_response: {} }), cwd: root, encoding: 'utf8' });
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', ''], command);
  const file = path.join(root, '.emberdoor', 'audit', 'actions.jsonl');
  if (!fs.existsSync(file)) return null;
  const last = JSON.parse(fs.readFileSync(file, 'utf8').trim());
  return [last.class, last.target];
}
const expect = (cases) => { for (const [command, want] of cases) assert.deepEqual(row(command), want, command); };

test('httpie: a key=value item means a POST, a plain request is not recorded', () => {
  expect([['http api.example.com/items name=x', ['outward', null]], ['http https://api.example.com/items', null]]);
});

test('what eval and xargs run is classified as itself', () => {
  expect([
    ['eval "git push origin main"', ['outward', 'origin']],
    ['ls | xargs -0 rm -rf', ['irreversible', null]],
  ]);
});

test('mail and remote copies name whom they reach', () => {
  expect([
    ['mail -s hi someone@example.com', ['outward', 'someone@example.com']],
    ['scp report.pdf me@host.example.com:/tmp/', ['outward', 'host.example.com']],
    ['rsync -a dir/ other/', null],
  ]);
});

test('deleting is irreversible, copying to a bucket is outward', () => {
  expect([
    ['find build -name "*.o" -delete', ['irreversible', 'build']],
    ['dd if=image.iso of=/dev/sdz', ['irreversible', '/dev/sdz']],
    ['gsutil rm gs://bucket/key', ['irreversible', 'gs://bucket/key']],
    ['rclone copy file remote://bucket', ['outward', 'remote://bucket']],
    ['mc ls local://bucket', null],
  ]);
});
