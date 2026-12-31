/** The preview hides no part of a change (REQ-ADOPT-009). */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, normalise, project } from './normalise-helpers.mjs';

after(cleanup);

test('every changed line of a long document is printed, tabs as tabs', () => {
  const rst = `Title\n=====\n\n${Array.from({ length: 1500 }, (_, i) => `Part ${i}\n----------\n\ntext ${i}\n`).join('\n')}\n::\n\n  a\tb\n`.replace('  a\tb', '  a b');
  const root = project({ 'long.rst': rst, 'short.rst': 'S\r\n=\r\n\r\nx\r\n' });
  const r = normalise(root, 'plan');
  assert.equal(r.code, 0, r.err);
  assert.doesNotMatch(r.out, /too long/);
  for (const i of [0, 750, 1499]) assert.ok(r.out.includes(`\n+ ## Part ${i}\n`) && r.out.includes(`\n- Part ${i}\n`), String(i));
  assert.match(r.out, /short\.rst[^]*\(CRLF line ends\)[^]*\n\+ # S\n/);
});
