// Issues #383 and #386: an installed plugin is only its own folder, so what its files point to is in it.
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkSelfContained, AUTHORING_URL } from '../../../scripts/lib/self-contained.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const roots = [];
after(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));

const P = 'plugins/emberdoor-x';
const SOUND = {
  LICENSE: 'Licence text\n',
  [`${P}/.claude-plugin/plugin.json`]: '{"name":"emberdoor-x"}',
  [`${P}/LICENSE`]: 'Licence text\n',
  [`${P}/scripts/a.mjs`]: 'process.exit(0);\n',
  [`${P}/skills/s/scripts/b.mjs`]: 'process.exit(0);\n',
};
/** A checkout with one sound plugin, changed by `files`; null removes a file. */
function check(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-self-'));
  roots.push(root);
  for (const [rel, text] of Object.entries({ ...SOUND, ...files })) {
    if (text === null) continue;
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return checkSelfContained({ root });
}
const agent = (text) => check({ [`${P}/agents/a.md`]: text });
const skill = (text) => check({ [`${P}/skills/s/SKILL.md`]: text });
function finds(result, ...parts) {
  assert.equal(result.errors.length, 1, JSON.stringify(result.errors));
  for (const p of parts) assert.ok(result.errors[0].includes(p), `"${p}" in: ${result.errors[0]}`);
}
const clean = (result) => assert.deepEqual([result.status, result.errors, result.unmeasured], ['clean', [], []]);

describe('the licence is in every plugin folder', () => {
  test('the plugins of this repository are self-contained', () => clean(checkSelfContained({ root: REPO })));
  test('missing or different, it is an error that says what to run', () => {
    clean(check());
    finds(check({ [`${P}/LICENSE`]: null }), P, 'licence file is missing', `cp LICENSE ${P}/LICENSE`);
    finds(check({ [`${P}/LICENSE`]: 'Another text\n' }), 'differs from the LICENSE file at the root', `cp LICENSE ${P}/LICENSE`);
  });
  test('line endings are not a difference', () => clean(check({ [`${P}/LICENSE`]: 'Licence text\r\n' })));
  test('with no licence at the root, or no plugin, nothing was measured', () => {
    assert.equal(check({ LICENSE: null }).status, 'unmeasured');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-self-'));
    roots.push(root);
    fs.writeFileSync(path.join(root, 'LICENSE'), 'x');
    assert.match(checkSelfContained({ root }).unmeasured.join(), /no plugin folder/);
  });
});

describe('links', () => {
  test('one that leaves the plugin folder, or starts at the root of a site, is dead', () => {
    for (const link of ['../../../LICENSE', '/en/start/', '../../emberdoor-y/README.md#a']) finds(agent(`text\n\nsee [it](${link})\n`), `${P}/agents/a.md:3`, link, 'Use the full address');
    finds(agent('[it]: ../../../SECURITY.md\n'), '../../../SECURITY.md');
  });
  test('one inside the folder, a full address and an anchor are sound, and a comment is not read', () => {
    clean(agent('[a](../LICENSE) [b](https://example.org/x) [c](#part) [d](mailto:a@example.org)\n<!-- from plugins/emberdoor-x/\n [e](../../../x.md) -->\n'));
  });
});

describe('paths and commands', () => {
  test('a script run through plugins/ is an error that gives the working form', () => {
    finds(agent('`node plugins/emberdoor-x/scripts/a.mjs --json`'), 'exists only in this repository', '${CLAUDE_PLUGIN_ROOT}/scripts/a.mjs');
    finds(agent('see `plugins/emberdoor-y/data/m.json`'), '`data/m.json` of the `emberdoor-y` plugin');
  });
  test('a path of another project, or in a full address, is not ours', () => clean(agent('`plugins/*/agents/*.md`, vendor/plugins/emberdoor-x/a and https://example.org/plugins/emberdoor-x/a')));
  test('${CLAUDE_PLUGIN_ROOT}/../ is an error', () => finds(agent('`${CLAUDE_PLUGIN_ROOT}/../scripts/a.mjs`'), 'leaves the plugin folder', 'Remove the "../"'));
  test('a bundled path must exist; one skill may use another', () => {
    finds(agent('`${CLAUDE_PLUGIN_ROOT}/scripts/gone.mjs`'), 'does not exist in the plugin');
    finds(skill('`${CLAUDE_SKILL_DIR}/scripts/gone.mjs`'), 'does not exist in the plugin');
    clean(skill('`${CLAUDE_SKILL_DIR}/scripts/b.mjs`, `${CLAUDE_SKILL_DIR}/../s/scripts/b.mjs`, in `${CLAUDE_PLUGIN_ROOT}/scripts/`.'));
  });
  test('a hook file is held to the same', () => finds(check({ [`${P}/hooks/hooks.json`]: '{"args":["${CLAUDE_PLUGIN_ROOT}/hooks/gone.mjs"]}' }), 'hooks.json:1', 'does not exist'));
  test('a bundled script run by a bare path is looked for in the wrong place', () => {
    finds(skill('`node scripts/b.mjs x`'), 'node "${CLAUDE_SKILL_DIR}/scripts/b.mjs"');
    finds(skill('`node scripts/a.mjs x`'), 'node "${CLAUDE_PLUGIN_ROOT}/scripts/a.mjs"');
    clean(skill("the project's own `node scripts/build.mjs`"));
  });
});

describe('AUTHORING.md', () => {
  test('named without its address it is an error, in every kind of file', () => {
    finds(agent('one\ntwo (AUTHORING §2)\n'), `${P}/agents/a.md:2`, 'State the rule', AUTHORING_URL);
    finds(check({ [`${P}/lib/a.mjs`]: '// AUTHORING.md section 1\n' }), `${P}/lib/a.mjs:1`);
  });
  test('one full address in the file is enough, and tests do not ship to be read', () => {
    clean(agent(`[AUTHORING.md](${AUTHORING_URL}) §2, and later AUTHORING.md §3\n`));
    clean(check({ [`${P}/test/a.test.mjs`]: '// AUTHORING 1.7\n' }));
  });
});
