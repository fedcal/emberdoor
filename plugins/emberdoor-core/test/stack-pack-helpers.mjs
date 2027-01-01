/**
 * Projects, plugins and tools made at test time, for the stack pack tests. No test needs a compiler, a
 * linter or a network: a tool is a few lines that print what a real one prints.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const PLUGINS = path.join(HERE, '..', '..');
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const made = [];

export const cleanUp = () => { for (const d of made.splice(0)) fs.rmSync(d, { recursive: true, force: true }); };

/** A temporary directory holding `files`: { 'a/b.json': object or text }. */
export function tree(files = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'stack-pack-')));
  made.push(dir);
  add(dir, files);
  return dir;
}

export function add(dir, files) {
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, ...name.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
}

/** The least git accepts as a repository. A project is the top of one, so that nothing above it is read. */
const REPOSITORY = { '.git/HEAD': 'ref: refs/heads/main\n', '.git/objects/info/keep': '', '.git/refs/heads/keep/none': '' };
export const project = (files = {}) => tree({ ...REPOSITORY, ...files });

/** The files of a package whose command runs `body`. */
export const npmTool = (name, body, bin = name) => ({
  [`node_modules/${name}/package.json`]: { name, version: '1.0.0', bin: { [bin]: 'cli.js' } },
  [`node_modules/${name}/cli.js`]: body,
});

const source = (url) => ({ title: 'Example', url, checkedOn: '2026-01-15' });

export const TOOL = Object.freeze({
  id: 'lint', title: 'The linter reports a problem', from: 'npm-package', name: 'lint-x', args: ['.'],
  exit: { clean: [0], findings: [1] },
  output: {
    format: 'lines', pattern: '^(?<file>[^:]+):(?<line>\\d+): (?<severity>\\w+) (?<code>[A-Z]\\d+) (?<message>.+)$', looked: '^read ', stopped: '^fatal: ',
    severities: [{ said: 'error', severity: 'high' }, { said: 'warning', severity: 'low' }],
  },
  failureMode: 'A rule of the project is broken.', source: source('https://example.test/lint'),
});

/** A valid stack pack; `over` replaces keys of its stack block. */
export const stackPack = (over = {}, id = 'example') => ({
  schema: 'pack.v3',
  pack: { id, kind: 'stack', name: 'Example', scope: 'Projects with a deno.json.', lastReviewed: null },
  boundary: { never: ['says that code is correct'], notCovered: [] },
  stack: { detect: { stacks: ['deno'] }, verify: [], lifecycle: [], checks: [], tools: [], reading: [], ...over },
});

/** The same in pack.v6, which says what code of the project runs. */
export const stackPack6 = (over = {}, id = 'example') => ({ ...stackPack({ runsCode: null, ...over }, id), schema: 'pack.v6' });

/** A plugins directory with one plugin, `demo`, that ships `packs` and `files`. */
export const pluginsWith = (packs, files = {}) => tree(Object.fromEntries([
  ['demo/.claude-plugin/plugin.json', { name: 'demo', version: '1.0.0' }],
  ...packs.map((p) => [`demo/packs/${p.pack.id}.json`, p]),
  ...Object.entries(files).map(([name, content]) => [`demo/${name}`, content]),
]));

/** Run the CLI as a person would, with an empty home directory. */
export function cli(root, args, env = {}) {
  const home = tree();
  const r = spawnSync(process.execPath, [CLI, ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, EMBERDOOR_PROJECT_DIR: root, CLAUDE_PROJECT_DIR: '', ...env },
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

/** Every file of a directory with its content, to prove that a run changed nothing. */
export function snapshot(dir) {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => { const f = path.join(e.parentPath ?? e.path, e.name); return `${path.relative(dir, f)}\n${fs.readFileSync(f, 'utf8')}`; }).sort();
}
