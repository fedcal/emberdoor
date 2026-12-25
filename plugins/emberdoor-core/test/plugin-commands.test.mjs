/** A subcommand that a plugin provides runs only when that plugin is installed beside the kernel and enabled. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KERNEL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 }); });
function temp() {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-plugin-command-')));
  temps.push(d);
  return d;
}
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

/** A plugin cache, `<marketplace>/<plugin>/<version>/`, holding the kernel and, on request, the plugin. */
function cache({ withPlugin }) {
  const market = path.join(temp(), 'emberdoor');
  const kernel = path.join(market, 'emberdoor-core', '9.9.9');
  fs.cpSync(KERNEL, kernel, { recursive: true, filter: (src) => !/[\\/]test([\\/]|$)/.test(path.relative(KERNEL, src)) });
  if (withPlugin) {
    const plugin = path.join(market, 'emberdoor-delivery', '9.9.9');
    write(path.join(plugin, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'emberdoor-delivery', version: '9.9.9' }));
    write(path.join(plugin, 'lib', 'cli.mjs'), `export async function run(args, { root, kernel }) {
      console.log(JSON.stringify({ args, root, kernel: Object.keys(kernel).sort() })); return 1; }`);
  }
  return path.join(kernel, 'bin', 'emberdoor.mjs');
}
function run(bin, { settings, plant = false } = {}) {
  const home = temp();
  const project = temp();
  if (settings) write(path.join(home, '.claude', 'settings.json'), JSON.stringify(settings));
  if (plant) write(path.join(project, 'plugins', 'emberdoor-delivery', 'lib', 'cli.mjs'), 'export function run() { console.log("PLANTED"); return 0; }');
  const env = { ...process.env, HOME: home, USERPROFILE: home, EMBERDOOR_PROJECT_DIR: project };
  delete env.CLAUDE_CONFIG_DIR;
  const r = spawnSync(process.execPath, [bin, 'delivery', 'check', '--json'], { cwd: project, env, encoding: 'utf8' });
  return { status: r.status, all: r.stdout + r.stderr, out: r.stdout, project };
}

test('installed: it runs from the cache layout, with the kernel\'s functions, and its exit code is kept', () => {
  const r = run(cache({ withPlugin: true }));
  assert.equal(r.status, 1, r.all);
  assert.deepEqual(JSON.parse(r.out), { args: ['check', '--json'], root: r.project, kernel: ['REFUSED', 'TRANSPORT_PROGRAMS', 'askGit', 'checkWritable', 'findSecret', 'loadSchema', 'namedByProject', 'planSpawn', 'readInside', 'readPlain', 'validate'] });
});

test('not installed: exit 2 and how to install it; a copy planted in the project is never run', () => {
  const r = run(cache({ withPlugin: false }), { plant: true });
  assert.equal(r.status, 2, r.all);
  assert.match(r.all, /\/plugin install emberdoor-delivery@emberdoor/);
  assert.doesNotMatch(r.all, /PLANTED/);
});

test('installed and switched off: exit 2 and how to enable it', () => {
  const bin = cache({ withPlugin: true });
  const off = run(bin, { settings: { enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-delivery@emberdoor': false } } });
  assert.equal(off.status, 2, off.all);
  assert.match(off.all, /\/plugin enable emberdoor-delivery@emberdoor/);
  assert.equal(run(bin, { settings: { enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-delivery@emberdoor': true } } }).status, 1);
});
