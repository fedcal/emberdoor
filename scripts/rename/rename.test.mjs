// node --test scripts/rename/rename.test.mjs
// The last group runs on the tree this file lives in, so it holds on any branch, before and after.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadMap, classify, rewrite, renamePath, plan, apply, trackedFiles } from './rename.mjs';
import { stubs, writeStubs } from './stubs.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..');
const map = loadMap();
const text = (s, rel = 'AUTHORING.md') => rewrite(rel, s, map);
const classes = (s, rel = 'AUTHORING.md') => classify(rel, s, map).map((h) => h.class);

test('renames plugins, references, tools, command, addresses and visible text', () => {
  assert.equal(text('`foundry-core` and foundry-dev:write-adr'), '`emberdoor-core` and emberdoor-dev:write-adr');
  assert.equal(text('mcp__plugin_foundry-core_foundry__memory_search'), 'mcp__plugin_emberdoor-core_emberdoor__memory_search');
  assert.equal(text('run foundry doctor, bin/foundry.mjs'), 'run emberdoor doctor, bin/emberdoor.mjs');
  assert.equal(text('https://fedcal.github.io/foundry/en/ https://github.com/fedcal/foundry'), 'https://emberdoor.federicocalo.dev/en/ https://github.com/fedcal/emberdoor');
  assert.equal(text('Foundry foundryInitialised FOUNDRY_HOOK'), 'Emberdoor emberdoorInitialised EMBERDOOR_HOOK');
});

test('renames the state folder, the variables, the gate ids, the profile key and the marketplace', () => {
  for (const [s, now] of [
    ['.foundry/config.json', '.emberdoor/config.json'], ["path.join(dir, '.foundry')", "path.join(dir, '.emberdoor')"],
    ['FOUNDRY_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR'], ['foundry-config-write', 'emberdoor-config-write'],
    ['"foundryConfig": {', '"emberdoorConfig": {'], ['extraKnownMarketplaces.foundry', 'extraKnownMarketplaces.emberdoor'],
    ['foundry-core@foundry', 'emberdoor-core@emberdoor'], ['`${dir}/.foundry/x`', '`${dir}/.emberdoor/x`'],
  ]) assert.equal(text(s), now);
});

test('the site leaves the base folder for its own domain', () => {
  assert.equal(text(String.raw`/fedcal\.github\.io\/foundry\/en\//`), String.raw`/emberdoor\.federicocalo\.dev\/en\//`);
  assert.equal(text("[a](/foundry/it/start/) `/foundry/${lang}/x` BASE = '/foundry'"), "[a](/it/start/) `/${lang}/x` BASE = ''");
  const config = "  site: 'https://fedcal.github.io',\n  base: '/foundry',\n";
  assert.equal(text(config, 'site/astro.config.mjs'), "  site: 'https://emberdoor.federicocalo.dev',\n  base: '/',\n");
  assert.equal(text('~/.config/foundry/config.json'), '~/.config/emberdoor/config.json');
});

test('keeps the compatibility module, except the switches a map edit names', () => {
  for (const dir of ['core/lib', 'business/hooks']) {
    const rel = `plugins/foundry-${dir}/names.mjs`;
    assert.equal(text("PRODUCT_NAMES = ['foundry', 'emberdoor']", rel), "PRODUCT_NAMES = ['foundry', 'emberdoor']");
    assert.equal(text("export const MARKETPLACE_ID = 'foundry';", rel), "export const MARKETPLACE_ID = 'emberdoor';");
    assert.deepEqual(classes('foundry', rel), ['compat']);
  }
  assert.match(text('export const NEW_STATE_DIR = STATE_DIRS[0];', 'plugins/foundry-core/lib/state-folders.mjs'), /STATE_DIRS\.at\(-1\)/);
});

test('keeps published schema addresses, and the folder of this repository until the last step', () => {
  const s = 'https://fedcal.github.io/foundry/schemas/finding.v1.schema.json';
  assert.equal(text(s), s);
  assert.equal(text('https://fedcal.github.io/foundry/schemas/new.v1.schema.json'), 'https://emberdoor.federicocalo.dev/schemas/new.v1.schema.json');
  assert.equal(text('see .foundry/runbooks/publish-release.md and .foundry/runbooks/x.md'), 'see .foundry/runbooks/publish-release.md and .emberdoor/runbooks/x.md');
  assert.match(text('# Foundry session-local state\n.foundry/scratch/\n', '.gitignore'), /^# Emberdoor[^]*\n\.emberdoor\/scratch\/\n[^]*\n\.foundry\/scratch\/\n$/);
});

test('no sentence about the earlier name is left in a README or on the project page', () => {
  assert.equal(text('Ideas from others. It is not [foundry-rs](https://github.com/foundry-rs/foundry), the Ethereum toolkit.\n', 'site/src/content/docs/en/project/index.mdx'), 'Ideas from others.\n');
  assert.equal(text('Idee di altri. Non è [foundry-rs](https://github.com/foundry-rs/foundry), il toolkit per Ethereum.\n', 'site/src/content/docs/it/project/index.mdx'), 'Idee di altri.\n');
  assert.equal(text('One maintainer. Foundry is not [foundry-rs](https://github.com/foundry-rs/foundry), the Ethereum toolkit.\n', 'README.md'), 'One maintainer.\n');
  assert.equal(text('Un maintainer. Foundry non è [foundry-rs](https://github.com/foundry-rs/foundry), il toolkit per Ethereum.\n', 'README.it.md'), 'Un maintainer.\n');
});

test('keeps third-party names and released tags', () => {
  for (const s of ['foundry-rs/foundry', 'Microsoft Foundry', 'CLAUDE_CODE_USE_FOUNDRY', 'foundry-core--v0.3.4']) assert.equal(text(s), s);
  assert.equal(text('foundry-core--v$VERSION'), 'emberdoor-core--v$VERSION');
});

test('keeps measured results, lines about the old name, and only the released part of a changelog', () => {
  const s = 'Foundry\n## [Unreleased]\nFoundry\n## [0.3.4] — 2026-12-18\nFoundry\n';
  assert.equal(text(s, 'evals/perf/results/x.md'), s);
  assert.equal(text(s, 'docs/adr/0012-x.md'), s);
  assert.equal(text(s, 'docs/adr/0001-x.md').includes('Foundry'), false);
  assert.equal(text('| R24 | Foundry |\n| R25 | "Foundry" is a crowded name |\n', 'ROADMAP.md'), '| R24 | Emberdoor |\n| R25 | "Foundry" is a crowded name |\n');
  assert.equal(text(s, 'CHANGELOG.md'), 'Emberdoor\n## [Unreleased]\nEmberdoor\n## [0.3.4] — 2026-12-18\nFoundry\n');
});

test('in the unreleased changelog keeps the command for a computer of before, and nothing else', () => {
  const command = '  claude plugin install <name>@foundry --scope project\n';
  for (const rel of ['CHANGELOG.md', 'site/src/content/docs/en/project/changelog.md', 'site/src/content/docs/it/project/changelog.md']) {
    assert.equal(text(command, rel), command);
    assert.equal(text(`- Run \`${command.trim()}\`.\n`, rel).includes('foundry'), false);
    assert.equal(text('  claude plugin install emberdoor-core@foundry\n', rel).includes('foundry'), false);
  }
  assert.equal(text(command, 'README.md').includes('foundry'), false);
});

test('a published schema is never edited; the name in an accepted value asks for vN+1', () => {
  const rel = 'plugins/foundry-core/schemas/plan.v1.schema.json';
  const s = '"description": "Foundry"\n"enum": ["foundry-core"]\n';
  assert.equal(text(s, rel), s);
  assert.deepEqual(classes(s, rel), ['frozen', 'vnext']);
  assert.equal(renamePath(rel, map), 'plugins/emberdoor-core/schemas/plan.v1.schema.json');
  assert.equal(text(s, 'plugins/foundry-core/schemas/brand-new.v1.schema.json').includes('oundry'), false);
});

test('fixes the English article and leaves Italian alone', () => {
  assert.equal(text('a Foundry gate, A `foundry-core` file, via Foundry'), 'an Emberdoor gate, An `emberdoor-core` file, via Emberdoor');
  assert.equal(text('serve a Foundry', 'README.it.md'), 'serve a Emberdoor');
  assert.equal(text('appartengono a `foundry-dev`', 'site/src/content/docs/it/plugins/ai.md'), 'appartengono a `emberdoor-dev`');
});

test('never writes the files that decide whether the gates are on', () => {
  for (const f of ['config', 'overrides', 'approvals']) assert.equal(text('Foundry foundry-core', `.foundry/${f}.json`), 'Foundry foundry-core');
});

test('moves plugin and agent-memory folders, gate pages and dated files, keeps .foundry', () => {
  assert.equal(renamePath('plugins/foundry-core/lib/foundry.mjs', map), 'plugins/emberdoor-core/lib/emberdoor.mjs');
  assert.equal(renamePath('.claude/agent-memory/foundry-pmo-roadmap-planner/MEMORY.md', map), '.claude/agent-memory/emberdoor-pmo-roadmap-planner/MEMORY.md');
  assert.equal(renamePath('site/a/gates/foundry-config-write.md', map), 'site/a/gates/emberdoor-config-write.md');
  assert.equal(renamePath('.foundry/runbooks/x.md', map), '.foundry/runbooks/x.md');
});

test('the marketplace gets one renames entry per released plugin, and a second run adds nothing', () => {
  const rel = '.claude-plugin/marketplace.json';
  const before = `${JSON.stringify({ name: 'foundry', plugins: [{ name: 'foundry-core' }, { name: 'foundry-unreleased' }] }, null, 2)}\n`;
  const once = text(before, rel);
  assert.deepEqual(JSON.parse(once), { name: 'emberdoor', plugins: [{ name: 'emberdoor-core' }, { name: 'emberdoor-unreleased' }], renames: { 'foundry-core': 'emberdoor-core' } });
  assert.equal(text(once, rel), once);
});

function repo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rename-'));
  execFileSync('git', ['init', '-q', dir]);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  }
  execFileSync('git', ['-C', dir, 'add', '-A']);
  return dir;
}

test('another name needs one change in the map, and takes no article fix without a vowel', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rename-map-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'map.json');
  fs.writeFileSync(file, fs.readFileSync(path.join(HERE, 'map.json'), 'utf8').replace('"to": "emberdoor"', '"to": "castgate"'));
  const other = loadMap(file);
  assert.equal(rewrite('AUTHORING.md', 'a Foundry gate in foundry-core', other), 'a Castgate gate in castgate-core');
  assert.equal(rewrite('README.md', 'https://fedcal.github.io/foundry/en/', other), 'https://castgate.federicocalo.dev/en/');
});

test('refuses while a file that protects the old folder still spells one name', (t) => {
  const rel = 'plugins/foundry-core/lib/switchboard-write.mjs';
  const dir = repo({ [rel]: "const DIR = '.foundry';\n" });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.throws(() => apply(dir, plan(dir, map)), /switchboard-write\.mjs/);
  assert.equal(fs.readFileSync(path.join(dir, rel), 'utf8'), "const DIR = '.foundry';\n");
  fs.writeFileSync(path.join(dir, rel), "import { STATE_DIRS } from './names.mjs';\n");
  apply(dir, plan(dir, map));
});

test('writes the upgrade page once, in both languages, and no domain file', (t) => {
  const dir = repo({ 'site/astro.config.mjs': 'x\n', 'site/src/content/docs/en/start/index.md': 'x\n', 'site/src/content/docs/it/start/index.md': 'x\n' });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  apply(dir, plan(dir, map));
  for (const l of ['en', 'it']) assert.match(fs.readFileSync(path.join(dir, `site/src/content/docs/${l}/start/upgrade.md`), 'utf8'), /marketplace update foundry/);
  assert.equal(fs.existsSync(path.join(dir, 'site/public/CNAME')), false, 'a workflow publishes the site: GitHub ignores the file');
  assert.deepEqual(plan(dir, map).files, []);
});

test('leaves the file where the desktop application keeps both names', () => {
  const both = "export const PRODUCT = { plugin: 'emberdoor-core' };\nexport const FORMER = { plugin: 'foundry-core', folder: '.foundry' };\n";
  assert.equal(text(both, 'desktop/src/core/identity.mjs'), both);
});

test('refuses the whole move when both names exist', (t) => {
  const dir = repo({ 'plugins/foundry-dev/a.md': 'Foundry', 'plugins/emberdoor-dev/a.md': 'x' });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.throws(() => apply(dir, plan(dir, map)), /both names exist/);
  assert.equal(fs.readFileSync(path.join(dir, 'plugins/foundry-dev/a.md'), 'utf8'), 'Foundry');
});

test('the check fails on one stray old name and passes after the rename', (t) => {
  const dir = repo({ 'docs/guide.md': 'Use Foundry.\n' });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const run = (...a) => spawnSync(process.execPath, [path.join(HERE, 'rename.mjs'), '--root', dir, ...a], { encoding: 'utf8' });
  assert.equal(run('--check').status, 1);
  assert.equal(run('--apply').status, 0);
  assert.equal(run('--check').status, 0);
  fs.writeFileSync(path.join(dir, 'docs/guide.md'), 'Use Emberdoor, or foundry-dev.\n');
  assert.match(run('--check').stderr, /docs\/guide\.md:1: old name \(plugin name\)/);
});

test('a folder with nothing to read is an error, not a clean check', (t) => {
  const dir = repo({});
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.equal(spawnSync(process.execPath, [path.join(HERE, 'rename.mjs'), '--root', dir, '--check']).status, 2);
});

test('the check reads files that were moved and not added yet', (t) => {
  const dir = repo({ 'plugins/foundry-dev/a.md': 'Foundry' });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  apply(dir, plan(dir, map));
  fs.writeFileSync(path.join(dir, 'plugins/emberdoor-dev/a.md'), 'Foundry');
  const r = spawnSync(process.execPath, [path.join(HERE, 'rename.mjs'), '--root', dir, '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /plugins\/emberdoor-dev\/a\.md:1/);
});

test('stubs answer at the old paths and the check leaves them there', (t) => {
  const dir = repo({ 'plugins/foundry-core/hooks/gate.mjs': 'process.exitCode = 2;\n', 'plugins/foundry-core/bin/foundry.mjs': 'console.log(process.argv[2]);\n' });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  apply(dir, plan(dir, map));
  assert.equal(writeStubs(dir, stubs(dir, map)).length, 2);
  assert.equal(writeStubs(dir, stubs(dir, map)).length, 0);
  assert.equal(spawnSync(process.execPath, [path.join(dir, 'plugins/foundry-core/hooks/gate.mjs')]).status, 2);
  assert.equal(spawnSync(process.execPath, [path.join(dir, 'plugins/foundry-core/bin/foundry.mjs'), 'x'], { encoding: 'utf8' }).stdout, 'x\n');
  assert.equal(spawnSync(process.execPath, [path.join(HERE, 'rename.mjs'), '--root', dir, '--check']).status, 0);
});

test('an unknown option is an error, not a silent preview', () => {
  assert.equal(spawnSync(process.execPath, [path.join(HERE, 'rename.mjs'), '--aply']).status, 2);
});

test('this repository: renaming twice is the same as once, and nothing old is left', () => {
  const p = plan(ROOT, map);
  assert.ok(p.matches.every((m) => map.classes[m.class]), 'every match has a class');
  assert.deepEqual(p.matches.filter((m) => m.class === 'vnext').map((m) => `${m.rel}:${m.line}`), [], 'a schema needs vN+1');
  for (const [rel, abs] of trackedFiles(ROOT)) {
    const buf = fs.readFileSync(abs);
    if (buf.includes(0)) continue;
    const to = renamePath(rel, map);
    const once = rewrite(rel, buf.toString('utf8'), map);
    assert.equal(renamePath(to, map), to, rel);
    assert.equal(rewrite(to, once, map), once, `${rel} changes on a second run`);
    assert.deepEqual(classify(to, once, map).filter((h) => h.class === 'rename').map((h) => h.kind), [], `${rel} keeps an old name`);
  }
});
