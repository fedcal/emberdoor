/** Projects built at run time in a temporary folder: links, sensitive names and huge files are not committed. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { run } from '../lib/cli.mjs';

/** A project that ran `emberdoor init`: `state: false` makes one that did not. */
export function project(files, { git = false, state = true } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'graph-')));
  if (state) fs.mkdirSync(path.join(root, '.emberdoor'));
  for (const [rel, content] of Object.entries(files)) write(root, rel, content);
  if (git) execFileSync('git', ['init', '-q'], { cwd: root });
  return root;
}

export function write(root, rel, content) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

export function graph(root, ...args) {
  const out = [];
  const code = run([...args.slice(0, 1), '--root', root, ...args.slice(1)], { out: (s) => out.push(s) });
  return { code, lines: out.join('\n').split('\n'), text: out.join('\n') };
}

export const stored = (root) => JSON.parse(fs.readFileSync(path.join(root, '.emberdoor', 'graph', 'graph.json'), 'utf8'));

export const jsSmall = () => project({
  'a.mjs': 'export const a = 1;\n',
  'b.mjs': "import { a } from './a.mjs';\n",
  'c.mjs': "\nexport { a } from './a';\n",
});

export const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const KERNEL = path.join(PLUGINS, 'emberdoor-core', 'bin', 'emberdoor.mjs');
export const OWN = path.join(PLUGINS, 'emberdoor-graph', 'scripts', 'graph.mjs');
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'graph-home-')));

/** A script of a plugin in its own process, for a person with no settings of their own. */
export function node(root, script, ...args) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, EMBERDOOR_PROJECT_DIR: root };
  delete env.CLAUDE_CONFIG_DIR;
  const r = spawnSync(process.execPath, [script, ...args], { cwd: root, env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
