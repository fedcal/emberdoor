// ROADMAP M106, REQ-K410B-030: a rendered artefact is one HTML file that needs no network. It carries its
// own styles, asks for nothing else, and its content security policy would refuse the request if it did.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { renderHtml } from '../lib/render-html.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-render-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const SOURCE = `---
schema: adr.v1
status: accepted
---
# Use one <queue>

Text with **bold**, *slanted*, \`a<b\` and [the source](https://example.com/a?x=1&y=2).
![a diagram](https://example.com/d.png) <img src=https://example.com/e.png> [bad](javascript:alert(1))

## Options

- one
  - nested
1. first

| name | cost |
|---|---|
| a \\| b | 1 |

\`\`\`
<script src="https://example.com/x.js"></script> @import url(https://example.com)
\`\`\`

> quoted

## Options
`;

const html = renderHtml(SOURCE);
/** The document without its text: what a browser would act on. */
const tags = html.match(/<[a-z!][^>]*>/gi);

describe('a rendered artefact', () => {
  test('asks the network for nothing: no tag or style loads a resource', () => {
    for (const tag of tags) {
      assert.doesNotMatch(tag, /^<(script|link|img|iframe|object|embed|video|audio|source|base|form)\b/i, tag);
      assert.doesNotMatch(tag, /\s(src|srcset|poster|background|data|action)\s*=/i, tag);
      assert.doesNotMatch(tag, /http-equiv="refresh"/i, tag);
    }
    const style = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
    assert.doesNotMatch(style, /url\(|@import|https?:/i);
  });

  test('has a policy that allows its own style, by hash, and nothing else', () => {
    const style = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
    const hash = crypto.createHash('sha256').update(style).digest('base64');
    assert.ok(html.includes(`content="default-src 'none'; style-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'"`));
  });

  test('shows markup of the source as text, and links only http, mailto and its own anchors', () => {
    assert.ok(html.includes('&lt;script src=&quot;https://example.com/x.js&quot;&gt;'));
    assert.ok(html.includes('&lt;img src=https://example.com/e.png&gt;'));
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    assert.ok(hrefs.length > 2);
    for (const h of hrefs) assert.match(h, /^(https?:|mailto:|#)/);
  });

  test('keeps the structure: contents, unique anchors, lists, table, frontmatter', () => {
    assert.match(html, /<title>Use one &lt;queue&gt;<\/title>/);
    assert.match(html, /<nav[^>]*>[\s\S]*href="#options"[\s\S]*href="#options-2"/);
    assert.match(html, /<ul>\s*<li>one\s*<ul>\s*<li>nested/);
    assert.match(html, /<ol>\s*<li>first/);
    assert.match(html, /<td>a \| b<\/td>/);
    assert.match(html, /<dt>status<\/dt><dd>accepted<\/dd>/);
    assert.match(html, /<strong>bold<\/strong>, <em>slanted<\/em>, <code>a&lt;b<\/code>/);
    assert.match(html, /@media print/);
  });

  test('the command writes one file beside the source and does not overwrite a file it did not write', () => {
    const md = path.join(dir, 'note.md');
    fs.writeFileSync(md, '# A note\r\n\r\nLine.\r\n');
    const run = (...a) => spawnSync(process.execPath, [CLI, 'render', ...a], { cwd: dir, encoding: 'utf8' });
    const first = run('note.md');
    assert.equal(first.status, 0, first.stderr);
    assert.match(fs.readFileSync(path.join(dir, 'note.html'), 'utf8'), /<h1 id="a-note">A note<\/h1>/);
    assert.equal(run('note.md').status, 0, 'its own output is written again');
    fs.writeFileSync(path.join(dir, 'mine.html'), '<p>by hand</p>');
    assert.equal(run('note.md', '--out', 'mine.html').status, 2);
    assert.equal(fs.readFileSync(path.join(dir, 'mine.html'), 'utf8'), '<p>by hand</p>');
    assert.equal(run('missing.md').status, 2);
    assert.equal(run('note.md', '--out', 'note.md').status, 2);
    for (const [name, content] of [['empty.md', ' \n'], ['blob.md', 'a\u0000b']]) {
      fs.writeFileSync(path.join(dir, name), content);
      assert.equal(run(name).status, 2, name);
    }
  });

  test('a heading that is a link is plain text in the contents', () => {
    const html = renderHtml('## [One](https://example.com)\n\n## Two\n');
    assert.match(html, /<li><a href="#[^"]*">One<\/a><\/li>/);
  });
});
