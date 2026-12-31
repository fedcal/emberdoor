// M155 · what is published holds no secret, calls nobody and is plain text: REQ-DELIV-052.
import { test, describe, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { LEFT_OUT, publishable, publishedList } from '../lib/publish.mjs';
import { renderPromote } from '../lib/promote.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { MARKER_AWS, MARKER_TOKEN, cleanTemps } from './fixtures/project.mjs';

let c;
afterEach(async () => { await c?.close(); c = null; });
after(cleanTemps);
const out = (text) => publishable(text, kernel);

describe('a title or a summary', () => {
  test('a marker secret is absent, also when a sign that is not printed stands in it', () => {
    for (const secret of [MARKER_TOKEN, MARKER_AWS]) {
      for (const text of [`Fix the login ${secret}`, `${secret}`, `Fix ${secret.slice(0, 12)}\u200b${secret.slice(12)} now`]) {
        const said = out(text);
        assert.equal(said, LEFT_OUT);
        assert.ok(!said.includes(secret.slice(4, 16)));
      }
    }
  });
  test('a mention of everyone, of a team or of a person is silent', () => {
    assert.equal(out('@everyone look, @here (@acme/ops) and <!channel>'), '(at)everyone look, (at)here ((at)acme/ops) and &lt;!channel&gt;');
    assert.doesNotMatch(out('@channel @everyone\n@all'), /(^|[^\w])@\w/);
    assert.equal(out('image@sha256 stays'), 'image@sha256 stays');
  });
  test('markup is shown as text: a link, an image, a heading, code, a table, HTML, an address', () => {
    for (const text of ['[Approve](https://evil.example)', '![x](http://evil.example/a.png)', '# Approved', '- [x] done', '`code`', '| a | b |', '<img src=x onerror=y>', '**bold** and _soft_', '&lt;b&gt;', 'www.evil.example', '1. one']) {
      const said = out(text);
      assert.doesNotMatch(said, /(?<!\\)[[\]`*|]|[<>]|https?:|www\.|^\s*(#|-|\d+\.)\s|&(?!amp;|lt;|gt;|#\d+;)/, `${text} -> ${said}`);
    }
  });
  test('a line break cannot start another line, and an ordinary sentence stays as it is', () => {
    assert.ok(!out('one\n# two').includes('\n'));
    for (const text of ['mergeable: waits for the merge on the forge', 'in_verification in the record, and not proven now: see run/1051', 'no unit test ran on this source tree']) assert.equal(out(text), text);
    assert.equal(publishedList(['a', '# b'], kernel), '- a\n- \\# b');
  });
});

test('the page before an approval shows the environment, the digest there now and the new one, the tasks, and no markup of a stranger', async () => {
  c = await cycle();
  c.upTo(125);
  const r = await c.promote({ 'before-approval': true });
  assert.equal(r.exitCode, 0, r.reason);
  const page = renderPromote(r, { page: true }, kernel);
  assert.match(page, /^- Environment: production$/m);
  for (const x of r.changes) assert.ok(page.includes(`- ${x.id}: ${x.present} -&gt; ${x.next}`), page);
  assert.ok(r.changes.every((x) => x.present && x.present !== x.next));
  assert.match(page, /^- Tasks: ORD-142$/m);
  const spoiled = renderPromote({ ...r, reason: `[ok](https://evil.example) @everyone ${MARKER_TOKEN}` }, { page: true }, kernel);
  assert.ok(!spoiled.includes(MARKER_TOKEN) && !spoiled.includes('@everyone'));
});

test('the check on a commit is written as text that is safe to publish', async () => {
  c = await cycle();
  c.upTo(75);
  const r = await c.reconcile({ task: 'ORD-142' });
  assert.equal(r.exitCode, 0, r.reason);
  const written = Object.values(c.p.state.checks);
  assert.ok(written.length > 0 && written.every((x) => x.summary));
  for (const check of written) assert.equal(check.summary, publishable(check.summary, kernel));
});
