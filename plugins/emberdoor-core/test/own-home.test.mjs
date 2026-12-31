/**
 * The test suite against the machine it runs on (issue #250, ROADMAP M95): a person's own global
 * configuration file must not change a result, and a managed file, whose path no variable moves,
 * must be named rather than show up as failures nobody can explain.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { globalConfigFile, managedConfigFile, sessionRecordsDir } from '../lib/config-layers.mjs';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HELPER = 'fixtures/own-home.mjs';
const LINE = `import './${HELPER}';`;
const plugins = fs.readdirSync(PLUGINS).filter((p) => fs.existsSync(path.join(PLUGINS, p, 'test')));

const testFiles = plugins.flatMap((p) => fs.readdirSync(path.join(PLUGINS, p, 'test')).filter((f) => f.endsWith('.test.mjs')).map((f) => ({ plugin: p, file: path.join(PLUGINS, p, 'test', f) })));

describe('tests do not read this machine\'s own configuration (#250)', () => {
  test('every test file of a plugin with the helper imports the empty home before anything else', () => {
    const covered = testFiles.filter(({ plugin }) => fs.existsSync(path.join(PLUGINS, plugin, 'test', HELPER)));
    assert.ok(covered.length > 60, `only ${covered.length} files found: the search is blind`);
    const missing = covered.filter(({ file }) => /^import\b.*$/m.exec(fs.readFileSync(file, 'utf8'))?.[0] !== LINE).map(({ file }) => path.relative(PLUGINS, file));
    assert.deepEqual(missing, [], `the first import of these files must be: ${LINE}`);
  });

  test('a plugin whose tests run a hook or the CLI has the helper, the same file everywhere', () => {
    const needing = [...new Set(testFiles.filter(({ file }) => /hooks\/|'hooks'|emberdoor-core/.test(fs.readFileSync(file, 'utf8')) && /node:child_process/.test(fs.readFileSync(file, 'utf8'))).map(({ plugin }) => plugin))];
    const own = fs.readFileSync(path.join(PLUGINS, 'emberdoor-core', 'test', HELPER), 'utf8');
    const missing = needing.filter((plugin) => !fs.existsSync(path.join(PLUGINS, plugin, 'test', HELPER)));
    assert.deepEqual(missing, [], `copy ${HELPER} into the tests of these plugins`);
    for (const plugin of needing) assert.equal(fs.readFileSync(path.join(PLUGINS, plugin, 'test', HELPER), 'utf8'), own, plugin);
  });

  test('a process started with a configuration of its own no longer sees it after the import', () => {
    const planted = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-planted-'));
    try {
      const script = `await import(${JSON.stringify(pathToFileURL(path.join(PLUGINS, 'emberdoor-core', 'test', HELPER)).href)});
        const l = await import(${JSON.stringify(pathToFileURL(path.join(PLUGINS, 'emberdoor-core', 'lib', 'config-layers.mjs')).href)});
        console.log(JSON.stringify([l.globalConfigFile(), l.sessionRecordsDir()]));`;
      const env = { ...process.env, HOME: planted, USERPROFILE: planted, XDG_CONFIG_HOME: planted, APPDATA: planted };
      const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { env, encoding: 'utf8', timeout: 3000 });
      assert.equal(r.status, 0, r.stderr);
      for (const file of JSON.parse(r.stdout)) assert.ok(!file.startsWith(planted) && !file.startsWith(fs.realpathSync.native(planted)), file);
    } finally {
      fs.rmSync(planted, { recursive: true, force: true });
    }
  });

  test('this process reads the empty home', () => {
    for (const file of [globalConfigFile(), sessionRecordsDir()]) assert.ok(file.startsWith(process.env.HOME), file);
    assert.equal(fs.existsSync(globalConfigFile()), false);
  });

  test('this machine has no managed Emberdoor file', () => {
    const file = managedConfigFile();
    assert.equal(fs.existsSync(file), false, `${file} exists. Its settings apply to every project on this machine, the test fixtures included, and its path cannot be moved (docs/adr/0008), so the other failures of this run may come from it. Run the suite on a machine without one, for example in CI.`);
  });
});
