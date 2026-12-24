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
  assert.equal(text('https://fedcal.github.io/foundry/en/ https://github.com/fedcal/foundry'), 'https://fedcal.github.io/emberdoor/en/ https://github.com/fedcal/emberdoor');
  assert.equal(text('Foundry foundryInitialised FOUNDRY_HOOK'), 'Emberdoor emberdoorInitialised EMBERDOOR_HOOK');
});

test('keeps what existing installs depend on', () => {
  for (const s of ['.foundry/config.json', "path.join(dir, '.foundry')", '**/.foundry/overrides.json', 'FOUNDRY_PROJECT_DIR',
    'FOUNDRY_PROFILES_DIR', 'foundry-config-write', '"foundryConfig": {', 'extraKnownMarketplaces.foundry',
    'claude plugin marketplace update foundry', 'https://fedcal.github.io/foundry/schemas/finding.v1.schema.json']) {
    assert.equal(text(s), s);
    assert.deepEqual([...new Set(classes(s))], ['compat'], s);
  }
  assert.equal(text('foundry-core@foundry'), 'emberdoor-core@foundry');
});

test('keeps third-party names and released tags', () => {
  for (const s of ['foundry-rs/foundry', 'Microsoft Foundry', 'CLAUDE_CODE_USE_FOUNDRY', 'foundry-core--v0.3.4']) assert.equal(text(s), s);
  assert.equal(text('foundry-core--v$VERSION'), 'emberdoor-core--v$VERSION');
});

test('keeps history whole, and only the released part of a changelog', () => {
  const s = 'Foundry\n## [Unreleased]\nFoundry\n## [0.3.4] — 2026-12-18\nFoundry\n';
  assert.equal(text(s, 'docs/adr/0001-x.md'), s);
  assert.equal(text(s, '.foundry/memory/facts/fact-0001.md'), s);
  assert.equal(text(s, 'CHANGELOG.md'), 'Emberdoor\n## [Unreleased]\nEmberdoor\n## [0.3.4] — 2026-12-18\nFoundry\n');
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

test('moves plugin and agent-memory folders, keeps .foundry, gate pages and dated files', () => {
  assert.equal(renamePath('plugins/foundry-core/lib/foundry.mjs', map), 'plugins/emberdoor-core/lib/emberdoor.mjs');
  assert.equal(renamePath('.claude/agent-memory/foundry-pmo-roadmap-planner/MEMORY.md', map), '.claude/agent-memory/emberdoor-pmo-roadmap-planner/MEMORY.md');
  for (const p of ['.foundry/runbooks/x.md', 'site/a/gates/foundry-config-write.md', 'docs/superpowers/specs/2026-08-27-foundry-design.md']) assert.equal(renamePath(p, map), p);
});

test('the marketplace gets one renames entry per released plugin, and a second run adds nothing', () => {
  const rel = '.claude-plugin/marketplace.json';
  const before = `${JSON.stringify({ name: 'foundry', plugins: [{ name: 'foundry-core' }, { name: 'foundry-unreleased' }] }, null, 2)}\n`;
  const once = text(before, rel);
  assert.deepEqual(JSON.parse(once), { name: 'foundry', plugins: [{ name: 'emberdoor-core' }, { name: 'emberdoor-unreleased' }], renames: { 'foundry-core': 'emberdoor-core' } });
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
  assert.match(rewrite('plugins/foundry-core/lib/coexistence.mjs', '/^foundry-/.test(name)', other), /castgate\|foundry/);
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
