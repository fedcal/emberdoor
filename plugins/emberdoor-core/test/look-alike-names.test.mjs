/**
 * macOS opens some look-alike names as the plain one: `conﬁg.json` with an `fi` ligature and
 * `overrideſ.json` with a long s are config.json and overrides.json there. The gates that protect
 * Emberdoor's own files must compare names as the volume does. They do so on every platform, so
 * these tests mean the same on Linux.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import { globMatch } from '../lib/write-rules.mjs';
import { hookResult } from './hook-wire.mjs';

const HOOKS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks');
const LONG_S = '\u017f';
const FI = '\ufb01';
const NAMES = [`con${FI}g.json`, `config.j${LONG_S}on`, `override${LONG_S}.json`, `OVERRIDE${LONG_S}.JSON`, `approval${LONG_S}.json`];

const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-names-')));
after(() => fs.rmSync(root, { recursive: true, force: true }));
fs.mkdirSync(path.join(root, '.git'));
ensureDirs(root);
// No protected paths, so that only the rule about Emberdoor's own files can answer.
fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify({ protectedPaths: [], readBeforeWrite: false }));

function ask(hook, tool, input) {
  const env = { ...process.env };
  for (const k of ['CLAUDE_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR']) delete env[k];
  const r = spawnSync(process.execPath, [path.join(HOOKS, `${hook}.mjs`)], {
    cwd: root, encoding: 'utf8', env, input: JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', tool_name: tool, tool_input: input }),
  });
  return hookResult(r, hook)?.hookSpecificOutput ?? null;
}
const write = (file) => ask('guard-write', 'Write', { file_path: file, content: '{}' });
const shell = (command) => ask('guard-bash', 'Bash', { command });

describe('look-alike names of the files that decide whether the gates are on', () => {
  for (const name of NAMES) {
    test(`Write to .emberdoor/${name} is asked`, () => {
      const out = write(`.emberdoor/${name}`);
      assert.equal(out?.permissionDecision, 'ask');
      assert.match(out.permissionDecisionReason, /Emberdoor's own configuration/);
    });

    test(`a shell write to .emberdoor/${name} is denied`, () => {
      for (const c of [`cp e.json .emberdoor/${name}`, `echo '{}' > .emberdoor/${name}`, `cd .emberdoor && tee ${name}`, `cp e.json .emberdoor/${name.slice(0, -2)}*`]) {
        const out = shell(c);
        assert.equal(out?.permissionDecision, 'deny', c);
        assert.match(out.permissionDecisionReason, /emberdoor-config-write/, c);
      }
    });
  }

  test('other files are not caught', () => {
    for (const f of [`docs/con${FI}g.json`, `.emberdoor/memory/${LONG_S}.md`, '.emberdoor/runbooks/deploy.md']) {
      assert.equal(write(f), null, f);
      assert.equal(shell(`cp e.json ${f}`), null, f);
    }
  });

  test('a protected path matches a look-alike where the volume folds case, and only there', () => {
    const files = [`.github/workflow${LONG_S}/ci.yml`, '.GitHub/Workflows/ci.yml'];
    for (const f of files) {
      assert.equal(globMatch('.github/workflows/**', f, true), true, f);
      assert.equal(globMatch('.github/workflows/**', f, false), false, f);
    }
  });

  test('the shared function: normalised, then folded through upper case', async () => {
    const { foldName } = await import('../lib/fold-name.mjs');
    for (const name of [...NAMES, 'Config.JSON']) assert.match(foldName(name), /^(config|overrides|approvals)\.json$/, name);
    // The capital sharp s has no upper case of its own, and macOS opens it as `ss` too.
    for (const c of ['\u00df', '\u1e9e']) assert.equal(foldName(`cla${c}es`), 'classes');
    assert.equal(foldName('caf\u00e9'), foldName('CAFE\u0301'), 'one letter or a letter and an accent');
    assert.notEqual(foldName('config.json'), foldName('config-json'));
  });
});
