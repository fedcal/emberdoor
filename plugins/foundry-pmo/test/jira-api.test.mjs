// Issue #301: the Jira instructions must not send anyone to the search endpoint being removed, to
// startAt paging on a search, or to the claim that API tokens cannot be scoped.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const docs = ['agents', 'skills'].flatMap((d) => fs.readdirSync(path.join(ROOT, d), { recursive: true })
  .filter((f) => String(f).endsWith('.md'))
  .map((f) => ({ file: `${d}/${f}`, text: fs.readFileSync(path.join(ROOT, d, String(f)), 'utf8') })));
const calls = docs.flatMap(({ file, text }) => [...text.matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => ({ file, code: m[1] })));

test('no command calls the search endpoint being removed', () => {
  for (const { file, code } of calls) assert.doesNotMatch(code, /rest\/api\/3\/search(?!\/(jql|approximate-count))/, file);
});

test('every Jira search asks for fields and does not page with startAt', () => {
  const searches = calls.filter((c) => c.code.includes('/rest/api/3/search/jql'));
  assert.ok(searches.length >= 3);
  for (const { file, code } of searches) {
    assert.match(code, /fields=/, file);
    assert.doesNotMatch(code, /startAt/, file);
  }
});

test('the token guidance no longer says a token cannot be scoped', () => {
  for (const { file, text } of docs) assert.doesNotMatch(text, /no scoping mechanism/i, file);
});
