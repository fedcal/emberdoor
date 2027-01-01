/** A page about noticing something is not a notice. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { protection } from '../skills/docs-site/scripts/lib/doc-detect.mjs';

test('licences and notices are protected, a how-to with the word in its name is not', () => {
  const why = (path) => protection(path, { path, class: 'document' }, null, { never: [], protectedPaths: [] });
  for (const p of ['NOTICE', 'notice.txt', 'NOTICE-third-party.md', 'LICENSE-MIT', 'docs/copyright.md', 'COPYING.rst']) assert.equal(why(p), 'a licence or a notice', p);
  for (const p of ['docs/how-to/notice-altered-records.md', 'copyright-guide.md']) assert.equal(why(p), null, p);
});
