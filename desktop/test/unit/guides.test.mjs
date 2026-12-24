import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { linkOf, PARTS, readGuides } from '../../src/core/guides.mjs';
import { connectionOf } from '../../src/renderer/connection.mjs';

const bundled = () => JSON.parse(readFileSync(new URL('../../src/data/guides.json', import.meta.url), 'utf8'));
const broken = (change) => { const raw = bundled(); change(raw.guides[1], raw); return () => readGuides(raw); };

test('the bundled guides can be read, and Foundry in an existing project comes first', () => {
  const { guides } = readGuides(bundled());
  assert.equal(guides[0].id, 'foundry');
  for (const guide of guides) assert.ok(guide.steps.length > 0 && PARTS.every((part) => Array.isArray(guide[part])));
});

test('a file that does not say whether it is a fixture is not taken as real', () => {
  assert.throws(broken((_, raw) => { delete raw.fixture; }), /missing fixture/);
  const raw = bundled();
  raw.fixture = 'no';
  assert.equal(readGuides(raw).fixture, true);
});

test('a missing language, an unknown field, a double identifier or a wrong first guide stops the build', () => {
  assert.throws(broken((g) => { g.steps[0].it = ' '; }), /guides\[1\]\.steps\[0\]: no text in it/);
  assert.throws(broken((g) => { g.token = 'x'; }), /unknown or missing token/);
  assert.throws(broken((g) => { delete g.disconnect; }), /unknown or missing disconnect/);
  assert.throws(broken((g) => { g.id = 'foundry'; }), /not a new identifier/);
  assert.throws(broken((_, raw) => { raw.guides.reverse(); }), /first guide/);
});

test('only https addresses are links, and only those in the file open', () => {
  for (const url of ['http://example.com', 'javascript:alert(1)', 'file:///etc/passwd', 'https://user:pass@example.com', 'example.com']) {
    assert.throws(broken((g) => { g.links[0].url = url; }), /not an https address/, url);
  }
  const guides = readGuides(bundled());
  assert.equal(linkOf(guides, 'example-page'), 'https://example.com/');
  assert.equal(linkOf(guides, 'https://example.com/'), null);
});

test('a platform is connected only after a check', () => {
  const at = (foundry) => connectionOf('foundry', { project: {}, programs: { foundry } }).state;
  assert.deepEqual([at({ state: 'found', enabled: true }), at({ state: 'found', enabled: false }), at({ state: 'absent' }), at({ state: 'unknown' })], ['connected', 'not-connected', 'not-connected', 'unchecked']);
  assert.equal(connectionOf('foundry', { project: null, programs: null }).state, 'unchecked');
  assert.deepEqual(connectionOf('jira', { project: {}, programs: { foundry: { state: 'found', enabled: true } } }), { state: 'unchecked', why: 'no-check' });
});
