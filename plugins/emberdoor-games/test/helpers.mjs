// A stand-in engine and small projects. The stand-in prints what its scenario says; the messages in
// the scenarios were written from Godot's source and test runners' source; what real ones printed is in engine/recorded.json.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { record } from '../lib/consent.mjs';

export const RUN = fileURLToPath(new URL('../scripts/run-game.mjs', import.meta.url));
export const ASSETS = fileURLToPath(new URL('../scripts/check-assets.mjs', import.meta.url));
export const BANNER = 'Godot Engine v4.8.stable.official.abcdef123 - https://godotengine.org\n\n';
export const MARKER = 'GAME REACHED END';

const made = [];
process.on('exit', () => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
export const tempDir = () => {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'games-test-')));
  made.push(d);
  return d;
};

export const write = (root, files) => {
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(root, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`);
  }
  return root;
};

const FAKE = `
import fs from 'node:fs';
import path from 'node:path';
const args = process.argv.slice(2);
const here = path.dirname(process.argv[1]);
const s = JSON.parse(fs.readFileSync(path.join(here, 'scenario.json'), 'utf8'));
const step = args.includes('--version') ? 'version' : args.includes('--import') ? 'import'
  : args.includes('--quit-after') ? 'run' : 'tests';
fs.appendFileSync(path.join(here, 'calls.jsonl'), JSON.stringify({ step, args, home: process.env.HOME, keys: Object.keys(process.env) }) + '\\n');
const d = s[step] ?? {};
for (const [name, text] of Object.entries(d.writes ?? {})) fs.writeFileSync(path.join(args[args.indexOf('--path') + 1], name), text);
for (const name of d.removes ?? []) fs.rmSync(path.join(args[args.indexOf('--path') + 1], name));
if (d.hang) setInterval(() => {}, 1000);
else {
  process.stdout.write(d.out ?? '');
  process.stderr.write(d.err ?? '');
  process.exitCode = d.code ?? 0;
  if (d.signal) process.kill(process.pid, d.signal);
}
`;

export const GUT_OK = 'Totals\n------\nScripts               1\nTests                 3\nPassing Tests         3\nAsserts               3\nTime              0.1s\n\n---- All tests passed! ----\n';

export const HEALTHY = {
  version: { out: '4.8.stable.official.abcdef123\n' },
  import: { out: BANNER },
  run: { out: `${BANNER}${MARKER}\n` },
  tests: { out: `${BANNER}${GUT_OK}` },
};

/** A project with a stand-in engine, allowed to run unless said otherwise. */
export function game({ scenario = {}, config = {}, files = {}, allow = true, features = '4.8' } = {}) {
  const root = tempDir();
  const bin = tempDir();
  const home = tempDir();
  const engine = path.join(bin, 'fake-godot.mjs');
  write(bin, { 'fake-godot.mjs': FAKE, 'scenario.json': { ...HEALTHY, ...scenario } });
  write(root, {
    'project.godot': `[application]\nrun/main_scene="res://main.tscn"\nconfig/features=PackedStringArray("${features}")\n`,
    'main.tscn': '[gd_scene format=3]\n[node name="Main" type="Node"]\n',
    'addons/gut/gut_cmdln.gd': '',
    'test/test_one.gd': '',
    '.emberdoor/config.json': { games: { engine, ...config, run: { frames: 60, endMarker: MARKER, ...config.run } } },
    ...files,
  });
  if (allow) record(root, engine, home);
  const calls = () => (fs.existsSync(path.join(bin, 'calls.jsonl'))
    ? fs.readFileSync(path.join(bin, 'calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);
  return { root, bin, home, engine, calls };
}

export function script(file, args, { home, env = {} } = {}) {
  const r = spawnSync(process.execPath, [file, ...args], { encoding: 'utf8', timeout: 20000, env: { ...process.env, ...(home ? { HOME: home, USERPROFILE: home } : {}), ...env } });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
