import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { FIRST, guidesFor, linkOf, readGuides, systemOf } from '../../src/core/guides.mjs';
import { TEXTS } from '../../src/locales/index.mjs';

const { en } = TEXTS;
import { connectionOf } from '../../src/core/connection.mjs';

const SHARED = new URL('../../../plugins/foundry-core/data/integrations.json', import.meta.url);
const load = (url) => JSON.parse(readFileSync(url, 'utf8'));
const fixture = () => load(new URL('../guides.fixture.json', import.meta.url));
const broken = (change) => { const raw = fixture(); change(raw.platforms[0], raw); return () => readGuides(raw); };

function checkGuides(guides) {
  assert.equal(guides.guides[0].id, FIRST, 'the first guide is how to add Foundry to an existing project');
  for (const { id, sections } of [...guides.guides, { id: 'common', sections: guides.common.sections }]) {
    for (const { part, items } of sections) {
      assert.ok(`connect.part.${part}` in en, part);
      assert.ok(items.length > 0, `${id}.${part}`);
    }
  }
  for (const guide of guides.guides.slice(1)) {
    const parts = guide.sections.map((s) => s.part);
    for (const part of ['plugins', 'steps', 'permissions', 'check', 'disconnect', 'paid', 'missing']) assert.ok(parts.includes(part), `${guide.id}.${part}`);
  }
}

test('the fixture has every part, and says that it is a fixture', () => {
  const guides = readGuides(fixture());
  checkGuides(guides);
  assert.equal(guides.fixture, true);
});

test('the shared file can be shown whole', { skip: existsSync(SHARED) ? false : 'plugins/foundry-core/data/integrations.json does not exist here' }, () => {
  const guides = readGuides(load(SHARED));
  for (const system of ['unix', 'windows']) checkGuides(guidesFor(guides, system));
  assert.equal(guides.fixture, false);
});

test('a missing language, a field the app would not show or an unknown source stops the build', () => {
  assert.throws(broken((p) => { p.steps[0].text.it = ' '; }), /platforms\[0\]\.steps\[0\]\.text\.it: expected text/);
  assert.throws(broken((p) => { p.news = []; }), /unknown or missing news/);
  assert.throws(broken((p) => { delete p.disconnect; }), /unknown or missing disconnect/);
  assert.throws(broken((p) => { p.sources = ['nowhere']; }), /unknown source nowhere/);
  assert.throws(broken((p, raw) => { raw.platforms.push(p); }), /same identifier/);
  assert.throws(broken((p) => { p.id = FIRST; }), /not an identifier/);
  assert.throws(broken((_, raw) => { raw.schema = 'something.v1'; }), /not integrations\.v1/);
  assert.throws(broken((p) => { p.steps[0].commands = ['example']; }), /commands\[0\]: expected an object/);
  assert.throws(broken((p) => { p.steps[0].commands[0].where = 'mars'; }), /unknown place mars/);
  assert.throws(broken((p) => { p.steps[0].commands[0].os = 'beos'; }), /unknown system beos/);
  assert.throws(broken((p) => { p.steps[2].check = false; }), /expected true/);
  assert.throws(broken((p) => { p.steps[0].sources = ['nowhere']; }), /unknown source nowhere/);
  assert.throws(broken((p) => { p.verify.sources = ['nowhere']; }), /unknown source nowhere/);
  assert.throws(broken((_, raw) => { raw.common.secretSources = ['nowhere']; }), /common: unknown source nowhere/);
  assert.throws(broken((p) => { p.paid[0].sources = []; }), /a paid plan needs its page/);
  assert.throws(broken((p) => { delete p.paid[0].sources; }), /unknown or missing sources/);
  for (const unseen of ['\u202E', '\u200B', '\n', '\u0007']) assert.throws(broken((p) => { p.steps[0].commands[0].run += unseen; }), /not seen/);
});

test('a file of another version is not an error: the window asks for an update of the app', () => {
  const read = guidesFor(readGuides({ schema: 'integrations.v2', anything: 1 }), 'unix');
  assert.deepEqual([read.newer, linkOf(read, 'example-page')], [true, null]);
  assert.ok('connect.newer' in en);
});

test('a person sees the commands of their own system, and no step that is only for the other', () => {
  const typed = (system) => {
    const { sections } = guidesFor(readGuides(fixture()), system).guides[1];
    const of = (part) => sections.find((s) => s.part === part).items;
    return { steps: of('steps').map((i) => i.commands.map((c) => c.run)), check: of('check')[0].commands.map((c) => c.run), replace: of('placeholders')[0].code };
  };
  assert.deepEqual(typed('unix'), { steps: [['export EXAMPLE=YOUR-VALUE'], ['example status "$EXAMPLE"']], check: ['example status "$EXAMPLE"'], replace: ['YOUR-VALUE'] });
  assert.deepEqual(typed('windows'), { steps: [['$env:EXAMPLE = "YOUR-VALUE"'], ['example status "$env:EXAMPLE"']], check: ['example status "$env:EXAMPLE"'], replace: ['YOUR-VALUE'] });
  assert.deepEqual(['win32', 'darwin', 'linux'].map(systemOf), ['windows', 'unix', 'unix']);
});

test('a command that two plugins share is shown once, after both', () => {
  const plugins = readGuides(fixture()).guides[1].sections.find((s) => s.part === 'plugins');
  assert.deepEqual(plugins.items.map((i) => i.commands.map((c) => c.run)), [['/example install one', '/example install two', '/example reload'], ['example list']]);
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
  const at = (foundry, doctor = null) => connectionOf('foundry', { project: {}, programs: { foundry }, doctor }).state;
  const on = { state: 'found', enabled: true };
  assert.deepEqual([at({ state: 'found', enabled: false }), at({ state: 'absent' }), at({ state: 'unknown' })], ['not-connected', 'not-connected', 'unchecked']);
  assert.equal(at(on), 'unchecked', 'an installed plugin is not yet a project that uses it');
  assert.deepEqual(['passed', 'failed', 'not-measured', 'unreadable', 'not-run'].map((verdict) => at(on, { verdict })), ['connected', 'not-connected', 'unchecked', 'unchecked', 'unchecked']);
  assert.equal(connectionOf('foundry', { project: null, programs: null }).state, 'unchecked');
  assert.deepEqual(connectionOf('jira', { project: {}, programs: { foundry: on }, doctor: { verdict: 'passed' } }), { state: 'unchecked', why: 'no-check', checkedAt: null });
});

test('every reason has its words', () => {
  const reasons = [...readFileSync(new URL('../../src/core/connection.mjs', import.meta.url), 'utf8').matchAll(/'((?:no|plugin|checks)-[a-z-]+)'/g)].map((m) => m[1]);
  assert.ok(reasons.length >= 8);
  for (const reason of reasons) assert.ok(`connect.why.${reason}` in en, reason);
});

test('a command or a text that hides something stops the build', () => {
  for (const hidden of ['\n', '\u202e', '\u200b', '\u2028']) {
    assert.throws(broken((_, raw) => { raw.common.plugins.check += hidden; }), /not seen/);
    assert.throws(broken((platform) => { platform.name = `a${hidden}b`; }), /not seen/);
  }
});
