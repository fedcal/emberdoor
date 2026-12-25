// ROADMAP M90: the claim gate raises nothing on the README and the home pages, which carry none of
// the words cut from them.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(PLUGIN, '..', '..');
const PAGES = ['README.md', 'README.it.md', 'site/src/content/docs/en/index.mdx', 'site/src/content/docs/it/index.mdx'];

/** What the gate answers when the text is written as outbound copy in an initialised project. */
function answer(text) {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'site-claims-'));
  try {
    fs.mkdirSync(path.join(project, '.emberdoor'));
    fs.writeFileSync(path.join(project, '.emberdoor', 'config.json'), '{}');
    const input = { hook_event_name: 'PreToolUse', tool_name: 'Write', cwd: project, session_id: 'site',
      tool_input: { file_path: path.join(project, 'launch', 'page.md'), content: text } };
    const run = spawnSync(process.execPath, [path.join(PLUGIN, 'hooks', 'guard-claims.mjs')], { input: JSON.stringify(input), encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout;
  } finally {
    fs.rmSync(project, { recursive: true, force: true });
  }
}

describe('README and home pages: the claims', () => {
  test('the gate does answer on a claim, so silence below means something', () => {
    assert.match(answer('The fastest tool there is.'), /"ask"/);
  });
  for (const page of PAGES) {
    test(`${page}: the claim gate raises nothing`, () => {
      assert.equal(answer(fs.readFileSync(path.join(REPO, page), 'utf8')), '');
    });
    test(`${page}: none of the cut words`, () => {
      assert.doesNotMatch(fs.readFileSync(path.join(REPO, page), 'utf8'), /better work|more secure|the only/i);
    });
  }
});
