/** Projects built at run time in a temporary folder: links, sensitive names and huge files are not committed. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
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
