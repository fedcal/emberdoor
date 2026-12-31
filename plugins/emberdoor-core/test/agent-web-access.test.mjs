// Every Emberdoor agent can search the web and open a source it wants to cite (maintainer decision,
// 2026-12-17). An explicit `tools:` list silently drops whatever it does not name, so the rule is
// checked on the field, and then on every shipped agent.
import './fixtures/own-home.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { missingWebTools } from '../../../scripts/lib/agent-web-access.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

describe('missingWebTools', () => {
  const cases = [
    ['no tools field inherits both', {}, []],
    ['an allowlist naming both', { tools: 'Read, WebSearch, WebFetch' }, []],
    ['an allowlist without WebSearch', { tools: 'Read, WebFetch' }, ['WebSearch']],
    ['an allowlist with neither', { tools: 'Read, Bash' }, ['WebSearch', 'WebFetch']],
    ['a YAML list', { tools: ['Read', 'WebFetch'] }, ['WebSearch']],
    ['a wildcard', { tools: '*' }, []],
    ['a domain-scoped entry is not full access', { tools: 'WebSearch, WebFetch(domain:example.com)' }, ['WebFetch']],
    ['inherited but denied', { disallowedTools: 'Write, WebSearch' }, ['WebSearch']],
    ['allowed and denied: the denial wins', { tools: 'WebSearch, WebFetch', disallowedTools: ['WebFetch'] }, ['WebFetch']],
  ];
  for (const [name, data, expected] of cases) {
    test(name, () => assert.deepEqual(missingWebTools(data), expected));
  }
});

test('every shipped agent declares both tools or inherits them', () => {
  const field = (fm, key) => new RegExp(`^${key}:[ \\t]*(.+)$`, 'm').exec(fm)?.[1];
  const files = fs.readdirSync(path.join(REPO, 'plugins')).flatMap((p) => {
    const dir = path.join(REPO, 'plugins', p, 'agents');
    return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => path.join(dir, f)) : [];
  });
  assert.ok(files.length > 0, 'no agent was found, so nothing was checked');
  const missing = files.flatMap((f) => {
    const fm = fs.readFileSync(f, 'utf8').split(/^---\r?$/m)[1];
    const lost = missingWebTools({ tools: field(fm, 'tools'), disallowedTools: field(fm, 'disallowedTools') });
    return lost.length ? [`${path.basename(f)}: ${lost.join(', ')}`] : [];
  });
  assert.deepEqual(missing, []);
});
