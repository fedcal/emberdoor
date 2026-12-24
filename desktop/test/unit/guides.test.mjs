import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { FIRST, linkOf, readGuides } from '../../src/core/guides.mjs';
import en from '../../src/locales/en.mjs';
import { connectionOf } from '../../src/core/connection.mjs';

const SHARED = new URL('../../../plugins/emberdoor-core/data/integrations.json', import.meta.url);
const load = (url) => JSON.parse(readFileSync(url, 'utf8'));
const fixture = () => load(new URL('../../src/data/guides.fixture.json', import.meta.url));
const broken = (change) => { const raw = fixture(); change(raw.platforms[0], raw); return () => readGuides(raw); };

function checkGuides(guides) {
  assert.equal(guides.guides[0].id, FIRST, 'the first guide is how to add Emberdoor to an existing project');
  for (const { id, sections } of [...guides.guides, { id: 'common', sections: guides.common.sections }]) {
    for (const { part, items } of sections) {
      assert.ok(`connect.part.${part}` in en, part);
      assert.ok(items.length > 0, `${id}.${part}`);
    }
  }
  for (const guide of guides.guides.slice(1)) {
    const parts = guide.sections.map((s) => s.part);
    for (const part of ['steps', 'permissions', 'check', 'disconnect', 'paid', 'missing']) assert.ok(parts.includes(part), `${guide.id}.${part}`);
  }
}

test('the fixture has every part, and says that it is a fixture', () => {
  const guides = readGuides(fixture());
  checkGuides(guides);
  assert.equal(guides.fixture, true);
});

test('the shared file can be shown whole', { skip: existsSync(SHARED) ? false : 'plugins/emberdoor-core/data/integrations.json does not exist here' }, () => {
  const guides = readGuides(load(SHARED));
  checkGuides(guides);
  assert.equal(guides.fixture, false);
});

test('a missing language, a field the app would not show or an unknown source stops the build', () => {
  assert.throws(broken((p) => { p.steps[0].text.it = ' '; }), /platforms\[0\]\.steps\[0\]\.text\.it: expected text/);
  assert.throws(broken((p) => { p.news = []; }), /unknown or missing news/);
  assert.throws(broken((p) => { delete p.disconnect; }), /unknown or missing disconnect/);
  assert.throws(broken((p) => { p.sources = ['nowhere']; }), /unknown source nowhere/);
  assert.throws(broken((p, raw) => { raw.platforms.push(p); }), /same identifier/);
  assert.throws(broken((p) => { p.id = FIRST; }), /not an identifier/);
  assert.throws(broken((_, raw) => { raw.schema = 'integrations.v2'; }), /not integrations\.v1/);
});

test('only https addresses are links, and only those in the file open', () => {
  for (const url of ['http://example.com', 'javascript:alert(1)', 'file:///etc/passwd', 'https://user:pass@example.com', 'example.com']) {
    assert.throws(broken((_, raw) => { raw.sources['example-page'].url = url; }), /not an https address/, url);
  }
  const guides = readGuides(fixture());
  assert.equal(linkOf(guides, 'example-page'), 'https://example.com/');
  assert.equal(linkOf(guides, 'https://example.com/'), null);
});

test('a platform is connected only after a check that passed', () => {
  const at = (emberdoor, doctor = null) => connectionOf('emberdoor', { project: {}, programs: { emberdoor }, doctor }).state;
  const on = { state: 'found', enabled: true };
  assert.deepEqual([at({ state: 'found', enabled: false }), at({ state: 'absent' }), at({ state: 'unknown' })], ['not-connected', 'not-connected', 'unchecked']);
  assert.equal(at(on), 'unchecked', 'an installed plugin is not yet a project that uses it');
  assert.deepEqual(['passed', 'failed', 'not-measured', 'unreadable', 'not-run'].map((verdict) => at(on, { verdict })), ['connected', 'not-connected', 'unchecked', 'unchecked', 'unchecked']);
  assert.equal(connectionOf('emberdoor', { project: null, programs: null }).state, 'unchecked');
  assert.deepEqual(connectionOf('jira', { project: {}, programs: { emberdoor: on }, doctor: { verdict: 'passed' } }), { state: 'unchecked', why: 'no-check' });
});

test('every reason has its words', () => {
  const reasons = [...readFileSync(new URL('../../src/core/connection.mjs', import.meta.url), 'utf8').matchAll(/'((?:no|plugin|checks)-[a-z-]+)'/g)].map((m) => m[1]);
  assert.ok(reasons.length >= 8);
  for (const reason of reasons) assert.ok(`connect.why.${reason}` in en, reason);
});
