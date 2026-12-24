/** What `lsappinfo` says about the process in front is read in both shapes it has, and nothing else counts as read. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pidIn } from '../quiet/front.mjs';

test('the process is read from either shape', () => {
  assert.equal(pidIn('    pid = 1078 !cgsConnection !signalled'), 1078);
  assert.equal(pidIn('"pid"=1078\n'), 1078);
});

test('what names no process is not read', () => {
  for (const said of ['', '[ NULL ] ', '"pid"=[ NULL ] ', 'parentpid = 3', 'pid = !!none']) assert.equal(pidIn(said), null, said);
});
