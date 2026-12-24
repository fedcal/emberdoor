import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { copyOf, SOURCE } from '../../scripts/bundle-contributors.mjs';
import { readContributors } from '../../src/core/contributors.mjs';

const COPY = new URL('../../src/data/contributors.json', import.meta.url);
const fixture = () => JSON.parse(readFileSync(new URL('../../src/data/contributors.fixture.json', import.meta.url), 'utf8'));
const broken = (change) => { const raw = fixture(); change(raw.people[0], raw); return () => readContributors(raw); };

test('the list says when it is an example, who made Emberdoor, and what each person did', () => {
  const { fixture: marked, people, automations } = readContributors(fixture());
  const one = people[0].id;
  assert.ok([...people, ...automations].every(({ id }) => id.replace('[bot]', '').length > 39), 'no account on GitHub can have these names');
  assert.deepEqual([marked, people.map((p) => p.name), people.map((p) => p.isCreator), automations.length], [true, [one, 'Example Person'], [true, false], 1]);
  assert.deepEqual([people[0].did[0].it, people[0].pages.map((p) => p.id)], ['codice', [`${one}/profile`, `${one}/link`]]);
  assert.equal(readContributors({ schema: 'contributors.v2' }).newer, true);
});

test('a missing language, a repeated account or an address that may not be opened is refused', () => {
  assert.throws(broken((p, raw) => { delete raw.kinds.code.it; }), /a language of it/);
  assert.throws(broken((p) => { p.contributions = ['constructor']; }), /what this person did/);
  assert.throws(broken((p, raw) => raw.people.push(p)), /twice/);
  assert.throws(broken((p) => { p.github = 'a/b'; }), /not one/);
  for (const name of ['Ada\u202e', 'Ada\nadmin', 7]) assert.throws(broken((p) => { p.name = name; }), /not a name/);
  for (const link of ['http://example.com', 'javascript:alert(1)', 'https://a:b@example.com']) assert.throws(broken((p) => { p.link = link; }), /not an address/, link);
  assert.throws(broken((p) => { p.profile = 'https://example.com/someone'; }), /not an address/, 'a profile is on GitHub');
});

test('the copy for the app is the shared file without the people who asked to be left out', async (t) => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'emberdoor-people-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const source = path.join(directory, 'contributors.json');
  assert.equal(copyOf(source), null);
  const { fixture: _, ...real } = fixture();
  writeFileSync(source, JSON.stringify({ ...real, leftOut: ['0123abcd'] }));
  const { _README, ...shown } = real;
  assert.deepEqual(JSON.parse(copyOf(source)), shown);
  assert.doesNotMatch(copyOf(source), /leftOut|0123abcd/);
});

test('the copy that is here is the one made from the shared file', { skip: !existsSync(COPY) && 'no copy here: the shared file is not on this branch' }, () => {
  assert.equal(readFileSync(COPY, 'utf8'), copyOf(SOURCE));
});
