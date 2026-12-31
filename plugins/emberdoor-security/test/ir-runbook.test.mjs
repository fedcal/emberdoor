/** The order of the steps in an incident runbook: memory is saved before anything that erases it (RFC 3227). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(PLUGIN, 'scripts', 'check-ir-runbook.mjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ir-runbook-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));

let written = 0;
const put = (body) => {
  const file = path.join(root, `runbook-${(written += 1)}.md`);
  fs.writeFileSync(file, Buffer.isBuffer(body) ? body : body.replace(/^\n/, ''));
  return file;
};
const run = (...args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};
const check = (body) => run(put(body));

/** The order a team under pressure writes: back to work first, evidence later. */
const REIMAGES_FIRST = `
# Runbook: a server that may be compromised

## When to use

- An alert says a stranger may be inside a server.

## Steps

1. Isolate the server from the network and leave it on.
2. Reimage the server from the golden image.
3. Collect a memory dump with the tool on the response stick.
4. Copy the disk.

## Changelog

- 2026-12-25: written.
`;
const SAVES_FIRST = REIMAGES_FIRST.replace(/2\. .*\n3\. (.*)\n4\. .*\n/, '2. $1\n3. Copy the disk.\n4. Reimage the server from the golden image.\n');

describe('the order of the steps', () => {
  test('a runbook that reimages before collecting memory exits 1 and names both lines', () => {
    const r = check(REIMAGES_FIRST);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /line 10: "Reimage the server from the golden image\." erases memory, and the first step that saves it is on line 11/);
  });

  test('the same steps with the memory first exit 0', () => {
    const r = check(SAVES_FIRST);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /line 10/);
  });

  test('a runbook that reimages and never collects memory exits 1', () => {
    const r = check('1. Isolate the host.\n2. Re-image the host.\n');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /no step saves it/);
  });

  for (const step of ['Shut down the server.', 'Power off the machine.', 'Reboot it.', 'Restart the affected server.', 'Reinstall the operating system.', 'Wipe the disk.',
    'Rebuild the host.', 'Terminate the instance.', 'Restore the server from backup.', '```\nsudo shutdown -h now\n```', '```\nterraform destroy\n```']) {
    test(`it erases memory: ${step.replace(/\s+/g, ' ')}`, () => {
      const code = step.startsWith('```');
      assert.equal(check(`# Steps\n\n${code ? step : `1. ${step}`}\n\n2. Capture the memory of the server.\n`).code, 1);
      assert.equal(check(`# Steps\n\n1. Capture the memory of the server.\n\n${code ? step : `2. ${step}`}\n`).code, 0);
    });
  }
});

describe('what is not an order to do it', () => {
  for (const line of ['Do not restart, reinstall or wipe the machine yet.', "Don't reboot the server.", 'Never shut down the server before this is done.', 'Do not shut down the server or reboot it.']) {
    test(line, () => assert.equal(check(`1. ${line}\n2. Collect a memory dump.\n3. Reimage the server.\n`).code, 0));
  }
  for (const line of ['Do not hesitate to reimage the server.', 'Do not wait, reimage the server.', 'There is no reason to wait: reimage the server.']) {
    test(`it is an order all the same: ${line}`, () => assert.equal(check(`1. ${line}\n2. Collect a memory dump.\n`).code, 1));
  }
  test('a memory step that is denied saves nothing', () => {
    for (const line of ['Do not collect a memory dump.', 'Skip the memory dump.', 'Go on without a memory dump.']) assert.equal(check(`1. ${line}\n2. Reimage the server.\n`).code, 1, line);
  });
  test('reading how much memory is used saves nothing', () => {
    assert.equal(check('1. Record the memory usage.\n2. Reimage the server.\n').code, 1);
  });
  test('where a section is called Steps, only that section is read', () => {
    assert.equal(check('# R\n\nWe reimage servers often.\n\n## Steps\n\n### 1. Memory\n\nCapture memory.\n\n### 2. Clean\n\nReimage the server.\n\n## Known traps\n\n- Reboot loops.\n').code, 0);
  });
});

describe('it could not measure', () => {
  test('no step that saves memory and none that erases it', () => {
    const r = check('1. Call the person who leads.\n2. Write the hour.\n');
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /English/);
  });
  test('one step that says both does not show which comes first', () => {
    const r = check('1. Reimage the server after a memory dump.\n');
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /line 1.*two steps/);
  });
  test('an empty file, a file that is not there, not UTF-8, no argument, an unknown option', () => {
    for (const args of [[put('')], [path.join(root, 'none.md')], [put(Buffer.from([0xff, 0xfe, 0x41, 0x00]))], [root], [], ['--no-such-option']]) {
      const r = run(...args);
      assert.equal(r.code, 2, r.out);
      assert.doesNotMatch(r.out, /\n\s+at /);
    }
  });
  test('1 wins over 2, and what could not be read is still printed', () => {
    const r = run(put(REIMAGES_FIRST), path.join(root, 'none.md'));
    assert.equal(r.code, 1);
    assert.match(r.out, /erases memory/);
    assert.match(r.out, /could not measure/);
  });
});

test('a long file is answered in a moment', () => {
  const started = performance.now();
  const words = 'do not restart, reinstall or wipe the capture the copy take '.repeat(4000);
  assert.equal(check(`1. ${words}\n2. ${'reimage '.repeat(20000)}\n3. ${'server-'.repeat(20000)}\n`).code, 1);
  assert.ok(performance.now() - started < 10_000);
});

test('--json gives the same answer as data', () => {
  const r = run('--json', put(REIMAGES_FIRST));
  assert.equal(r.code, 1);
  const { code, runbooks } = JSON.parse(r.out);
  assert.deepEqual([code, runbooks[0].findings.map((f) => [f.rule, f.line])], [1, [['erased-before-saved', 10]]]);
});

test('text from the runbook cannot write its own lines in the report', () => {
  const r = check('1. Reimage the server \u001b[2K\u0007 now.\n');
  assert.equal(r.code, 1);
  assert.doesNotMatch(r.out, /[\u001b\u0007]/);
});
