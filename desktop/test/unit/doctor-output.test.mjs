import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDoctor } from '../../src/core/doctor-output.mjs';

const OK = `  ok   config.json present and parses as JSON
 note  scale: not set
         run \`emberdoor profile\`
         second line

All checks passed.
`;

test('checks, details and the verdict are read', () => {
  const r = parseDoctor({ stdout: OK, code: 0 });
  assert.equal(r.verdict, 'passed');
  assert.deepEqual(r.checks, [
    { status: 'ok', label: 'config.json present and parses as JSON', detail: '' },
    { status: 'note', label: 'scale: not set', detail: 'run `emberdoor profile`\nsecond line' },
  ]);
});

test('exit 1 with a FAIL line is failed; exit 2 with a CNM line is not measured', () => {
  assert.equal(parseDoctor({ stdout: ' FAIL  config.json missing\n\n1 check(s) failed.\n', code: 1 }).verdict, 'failed');
  assert.equal(parseDoctor({ stdout: ' CNM   MCP server\n\nNothing failed, but 1 check(s) could not measure (could-not-measure): exit 2.\n', code: 2 }).verdict, 'not-measured');
});

test('output that disagrees with the exit code is unreadable, never a pass', () => {
  assert.equal(parseDoctor({ stdout: ' FAIL  x\n', code: 0 }).verdict, 'unreadable');
  assert.equal(parseDoctor({ stdout: OK, code: 1 }).verdict, 'unreadable');
  assert.equal(parseDoctor({ stdout: '', code: 0 }).verdict, 'unreadable');
  assert.equal(parseDoctor({ stdout: OK, code: null }).verdict, 'unreadable');
});

test('a line in an unknown shape is kept and makes the result unreadable', () => {
  const r = parseDoctor({ stdout: `${OK} WAT   something new\n`, code: 0 });
  assert.equal(r.verdict, 'unreadable');
  assert.deepEqual(r.unparsed, [' WAT   something new']);
});
