/**
 * `emberdoor bench inventory --files <n>[,<n>...]` (ROADMAP M138, REQ-ADOPT-025).
 *
 * Builds a repository of each size in a temporary folder, runs the real `inventory build` on it and prints the
 * time, the peak memory of that process and the size of the inventory. No size is built in and no limit is judged:
 * the sizes are for the maintainer to choose (Q162), so without them it measures nothing and exits 2.
 *
 * The peak memory is that of the build itself; the git programs it starts are not in it. The files are small and
 * alike, so a real project of the same number of files can cost more. Node standard library only.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
const FORMAT = 'emberdoor-bench-inventory';
const MAX_FILES = 999_999;
const PER_FOLDER = 100;
const LIMIT_MS = 900_000;
const COST_FILE = 'EMBERDOOR_BENCH_COST';
/** Loaded before the build: it writes what the process used when it ends. `maxRSS` is in kilobytes on every system. */
const PROBE = `data:text/javascript,${encodeURIComponent(`import fs from 'node:fs'; process.on('exit', () => { const u = process.cpuUsage(); fs.writeFileSync(process.env.${COST_FILE}, JSON.stringify({ cpuMs: Math.round((u.user + u.system) / 1000), peakKb: process.resourceUsage().maxRSS })); });`)}`;

export const INVENTORY_USAGE = 'inventory --files <n>[,<n>...] [--out <file> [--force]]';

/** File `i` of the fixture: mostly source, with documents, settings and tests among them. */
function fileOf(i) {
  const dir = `part-${Math.floor(i / PER_FOLDER)}`;
  if (i === 0) return ['package.json', '{ "name": "bench", "scripts": { "test": "node --test" } }\n'];
  if (i % 10 === 0) return [`docs/${dir}/page-${i}.md`, `# Page ${i}\n\nWhat part ${i} does.\n`];
  if (i % 10 === 1) return [`src/${dir}/settings-${i}.json`, `{ "id": ${i} }\n`];
  if (i % 10 === 2) return [`test/${dir}/file-${i}.test.mjs`, `import test from 'node:test';\ntest('${i}', () => {});\n`];
  if (i % 10 < 6) return [`src/${dir}/part_${i}.py`, `import os\n\ndef part_${i}():\n    return os.environ["PART_${i % 50}"]\n`];
  return [`src/${dir}/file-${i}.mjs`, `export function part${i}(value) {\n  return value ?? process.${'env'}.PART_${i % 50};\n}\n`];
}

/** Git's own clean-up is off: it would go on in the background, be measured, and still write while the folder is deleted. */
function makeRepository(root, files) {
  const made = new Set();
  const put = (rel, text) => {
    const dir = path.join(root, path.dirname(rel));
    if (!made.has(dir)) { fs.mkdirSync(dir, { recursive: true }); made.add(dir); }
    fs.writeFileSync(path.join(root, rel), text);
  };
  for (let i = 0; i < files; i += 1) put(...fileOf(i));
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k))), GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(root, 'none') };
  const who = ['-c', 'user.name=bench', '-c', 'user.email=bench@example.invalid', '-c', 'core.autocrlf=false', '-c', 'gc.auto=0', '-c', 'maintenance.auto=false'];
  for (const args of [['init', '-q'], ['add', '-A'], ['commit', '-qm', 'fixture']]) {
    const r = spawnSync('git', ['-C', root, ...who, ...args], { env, stdio: 'ignore', timeout: LIMIT_MS });
    if (r.status !== 0) throw new Error('git could not make the fixture');
  }
  put(`.${'emberdoor'}/config.json`, '{}\n');
}

/** `{ files, ms, cpuMs, peakKb, inventoryBytes }` of one build. */
function measure(files) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-bench-inventory-')));
  try {
    const root = path.join(base, 'project');
    const cost = path.join(base, 'cost.json');
    fs.mkdirSync(root);
    makeRepository(root, files);
    const env = { ...process.env, EMBERDOOR_PROJECT_DIR: root, [COST_FILE]: cost };
    const start = performance.now();
    const r = spawnSync(process.execPath, ['--import', PROBE, CLI, 'inventory', 'build'], { cwd: root, env, encoding: 'utf8', timeout: LIMIT_MS, maxBuffer: 2 ** 28 });
    const ms = Math.round(performance.now() - start);
    if (r.status !== 0) throw new Error('the build did not end with 0');
    const inventory = path.join(root, `.${'emberdoor'}`, 'inventory', 'inventory.json');
    return { files, ms, ...JSON.parse(fs.readFileSync(cost, 'utf8')), inventoryBytes: fs.statSync(inventory).size };
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
}

const mb = (bytes) => (bytes / 2 ** 20).toFixed(1);

export function renderInventory(m) {
  const row = (cells) => cells.map((c) => String(c).padStart(16)).join('');
  return [
    `Cost of \`inventory build\` on made-up repositories, one run each (${m.date}, ${m.platform} ${m.arch}, node ${m.node})`,
    row(['files', 'time ms', 'processor ms', 'peak memory MB', 'inventory MB']),
    ...m.sizes.map((s) => row([s.files, s.ms, s.cpuMs, mb(s.peakKb * 1024), mb(s.inventoryBytes)])),
    'The memory of the git programs it starts is not counted. Measured and published; no limit is judged here.',
  ].join('\n');
}

export function benchInventory(args, { out, usage, split, intArg, writeNew }) {
  const p = split(args.filter((a) => a !== '--force'), ['--files', '--out']);
  const sizes = p?.flags['--files']?.split(',').map((n) => intArg(n, 1, MAX_FILES));
  if (!p || p.rest.length || !sizes || sizes.includes(null)) return usage();
  let measured;
  try { measured = sizes.map(measure); } catch (e) {
    out(`could-not-measure: ${/^(git|the build)/.test(e?.message ?? '') ? e.message : 'the fixture could not be made or measured'}.`);
    return 2;
  }
  const m = { format: FORMAT, version: 1, date: new Date().toISOString().slice(0, 10), node: process.version, platform: process.platform, arch: process.arch, sizes: measured };
  if (p.flags['--out'] && !writeNew(p.flags['--out'], `${JSON.stringify(m, null, 2)}\n`, args.includes('--force'))) {
    out('could-not-measure: the --out file already exists or is a link; name a new file, or pass --force to replace a regular file.');
    return 2;
  }
  out(renderInventory(m));
  return 0;
}
