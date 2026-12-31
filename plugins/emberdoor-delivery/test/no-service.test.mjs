// M152 · the user's own accounts, and nothing in between: REQ-DELIV-065.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { findSecret } from '../../emberdoor-core/lib/write-rules.mjs';
import { shipped } from './fixtures/source.mjs';

// The vendors whose platforms the tenant file can name, and the documentation of the runtime.
const VENDORS = [
  'github.com', 'gitlab.com', 'atlassian.com', 'atlassian.net', 'slack.com', 'microsoft.com', 'claude.com', 'azure.com',
];
// Placeholders, a schema identifier, and the home page and source of this project in the manifest and
// the README. None of them is called: only lib/adapters/ holds an address that is.
const NOT_CALLED = ['example.com', 'example', 'json.schemastore.org', 'json-schema.org', 'fedcal.github.io', 'federicocalo.dev'];
const inside = (host, list) => list.some((d) => host === d || host.endsWith(`.${d}`));
const hostsOf = (text) => [...text.matchAll(/\bhttps?:\/\/([^/\s"'`<>)\\{}$:?#]+)/g)].map((m) => m[1].toLowerCase().replace(/[.,;]+$/, ''));

test('every address in the released files is a vendor\'s, a placeholder or a link of this project', () => {
  const files = shipped();
  assert.ok(files.length > 10);
  // The licence is the unchanged copy of the repository's own, which validate-assets compares.
  for (const { rel, text } of files.filter((f) => f.rel !== 'LICENSE')) {
    for (const host of hostsOf(text)) assert.ok(inside(host, [...VENDORS, ...NOT_CALLED]), `${rel}: ${host}`);
  }
});

// `check` and `read` call the first. The second is called by nothing here: it is printed in the pipeline for GitHub Actions, whose
// runner fetches Emberdoor's public source from there. Such a project is on github.com already, so no other company is added.
// The page of this project is a link that a person is told to read while the cycle is off. No code opens it.
const PRINTED_ONLY = ['lib/experimental.mjs emberdoor.federicocalo.dev'];
test('the code itself holds two addresses, both of a platform of the tenant file, and one link that it prints', () => {
  const inCode = shipped((rel) => rel.endsWith('.mjs'))
    .flatMap(({ rel, text }) => hostsOf(text.replace(/\/\*[\s\S]*?\*\//g, '')).map((host) => `${rel} ${host}`));
  assert.deepEqual([...new Set(inCode)].sort(), ['lib/adapters/github-pipeline.mjs github.com', 'lib/adapters/github.mjs api.github.com', ...PRINTED_ONLY].sort());
});

test('no shared key, client secret or account identifier is shipped', () => {
  for (const { rel, text } of shipped()) {
    assert.equal(findSecret(text), null, rel);
    assert.doesNotMatch(text, /client_?secret|telemetry_?key|write_?key/i, rel);
  }
});
