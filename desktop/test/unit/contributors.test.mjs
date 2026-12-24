import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { noticesInside } from '../../src/core/about.mjs';
import { readContributors } from '../../src/core/contributors.mjs';

const fixture = () => JSON.parse(readFileSync(new URL('../../src/data/contributors.fixture.json', import.meta.url), 'utf8'));
const broken = (change) => { const raw = fixture(); change(raw.people[0], raw); return () => readContributors(raw); };

test('the list says when it is an example, and another version asks for an update', () => {
  const { fixture: marked, people } = readContributors(fixture());
  assert.deepEqual([marked, people.length, people[1].page], [true, 2, null]);
  assert.equal(readContributors({ schema: 'contributors.v2' }).newer, true);
});

test('a missing language, a repeated person or an address that is not https is refused', () => {
  assert.throws(broken((p) => { delete p.did.it; }), /language is missing/);
  assert.throws(broken((p, raw) => raw.people.push(p)), /same identifier/);
  assert.throws(broken((p) => { p.id = 'author'; }), /not an identifier/);
  for (const page of ['http://example.com', 'javascript:alert(1)', 'https://a:b@example.com']) assert.throws(broken((p) => { p.page = page; }), /not an https/, page);
});

test('the notices in the window are those of what is inside, with each licence whole', () => {
  const shown = noticesInside(readFileSync(new URL('../../THIRD-PARTY-NOTICES.md', import.meta.url), 'utf8'));
  for (const name of ['react-native-web', 'react-dom', 'scheduler']) assert.match(shown, new RegExp(`### ${name} [\\d.]+ \\(MIT\\)`));
  assert.ok(shown.split('Permission is hereby granted').length > 6 && !shown.includes('playwright-core'));
});
