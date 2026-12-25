/** generate-palette.mjs (REQ-CRAFT-002, -003, -007 to -011). */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildPalette, STRATEGIES, THEMES } from '../skills/design-palette/scripts/palette-build.mjs';
import { toManifest, tokenMaps } from '../skills/design-palette/scripts/palette-output.mjs';
import { checkPalette } from '../skills/design-palette/scripts/check-palette.mjs';
import { separation, fromOklch } from '../skills/design-palette/scripts/palette-color.mjs';

const SKILLS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills');
const GENERATE = path.join(SKILLS, 'design-palette', 'scripts', 'generate-palette.mjs');
const CHECK = path.join(SKILLS, 'design-palette', 'scripts', 'check-palette.mjs');
const CONTRAST = path.join(SKILLS, 'design-tokens', 'scripts', 'check-token-contrast.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-palette-gen-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const node = (script, ...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
let n = 0;
const out = () => path.join(dir, `o${n += 1}`);

const HUES = Array.from({ length: 12 }, (_, i) => fromOklch({ l: 0.55, c: 0.15, h: i * 30 }).hex);
const HARD = ['#ffe600', '#000000', '#ffffff', '#808080', '#767676', '#ff0000', '#00ff00', '#0000ff', '#0b5fff', '#f5f5dc'];

describe('every seed gives a palette that both checkers accept', () => {
  for (const strategy of STRATEGIES) {
    // The widest-separation search is the slow one: fewer seeds are enough to hold it to the rule.
    const seeds = [...HUES.filter((_, i) => strategy !== 'separated' || i % 3 === 0), ...HARD.slice(0, strategy === 'separated' ? 5 : undefined)];
    test(`${strategy}: ${seeds.length} seeds, four themes`, () => {
      for (const seed of seeds) {
        const p = buildPalette({ seed, strategy });
        const report = checkPalette(tokenMaps(p), toManifest(p));
        const bad = [...report.contrast, ...report.separation].filter((r) => r.status !== 'pass');
        assert.deepEqual(bad.slice(0, 2), [], `${seed} ${strategy}`);
        assert.equal(report.code, 0);
        assert.equal(p.seed, seed, 'the seed is kept');
      }
    });
  }

  test('the files on disk pass the two command-line checkers, with every theme complete', () => {
    const d = out();
    const g = node(GENERATE, '--seed', '#0b5fff', '--strategy', 'conventional', '--out', d);
    assert.equal(g.status, 0, g.stderr);
    assert.deepEqual(fs.readdirSync(d).sort(), ['palette.css', 'palette.tokens.json', 'tokens.manifest.json']);
    const css = path.join(d, 'palette.css');
    const man = path.join(d, 'tokens.manifest.json');
    const a = node(CONTRAST, css, '--manifest', man, '--complete');
    assert.equal(a.status, 0, a.stderr);
    const b = node(CHECK, css, '--manifest', man);
    assert.equal(b.status, 0, b.stderr);
    // The media queries are measured as themes of their own, not skipped.
    assert.match(a.stdout, /\(prefers-color-scheme: dark\).*\(prefers-contrast: more\)/);
  });
});

describe('the seed is never changed in silence', () => {
  test('a yellow that cannot be a button on white is reported, kept, and adapted under another name', () => {
    const p = buildPalette({ seed: '#ffe600', strategy: 'conventional' });
    const a = p.adaptations.find((x) => x.theme === 'light' && x.role === '--color-action-primary');
    assert.ok(a, 'the adaptation is reported');
    assert.ok(a.ratio < a.needed && a.needed === 3);
    assert.notEqual(a.used, '#ffe600');
    assert.ok(a.distance > 0);
    assert.equal(p.primitives['--brand-seed'], '#ffe600');
  });
  test('a seed that works is used as it is', () => {
    const p = buildPalette({ seed: '#0b5fff', strategy: 'conventional' });
    assert.equal(p.themes.light['--color-action-primary'], '--brand-seed');
    assert.equal(p.adaptations.some((x) => x.theme === 'light'), false);
  });
  test('the command names the role, the ratio, the need and the nearest colour; --strict exits 1', () => {
    const r = node(GENERATE, '--seed', '#ffe600', '--strategy', 'conventional');
    assert.equal(r.status, 0);
    assert.match(r.stdout, /ADAPTED\s+\[light\] --color-action-primary.*#ffe600.*1\.\d\d:1.*needs 3:1.*#[0-9a-f]{6}/);
    assert.equal(node(GENERATE, '--seed', '#ffe600', '--strategy', 'conventional', '--strict').status, 1);
  });
  test('a state colour the person gives is kept or reported in the same way', () => {
    const kept = buildPalette({ seed: '#0b5fff', strategy: 'conventional', given: { error: '#b3261e' } });
    assert.equal(kept.primitives['--danger-given'], '#b3261e');
    const moved = buildPalette({ seed: '#0b5fff', strategy: 'conventional', given: { error: '#ffb3ad' } });
    assert.ok(moved.adaptations.some((x) => x.role === '--color-surface-danger' && x.seed === '#ffb3ad'));
  });
});

describe('what comes out', () => {
  const p = buildPalette({ seed: '#0b5fff', strategy: 'separated' });

  test('semantic tokens refer to primitives only, and every theme sets the same names', () => {
    const names = Object.keys(p.themes.light).sort();
    for (const t of THEMES) {
      assert.deepEqual(Object.keys(p.themes[t]).sort(), names);
      for (const ref of Object.values(p.themes[t])) assert.ok(p.primitives[ref], `${ref} exists`);
    }
    for (const s of ['success', 'warning', 'danger', 'info', 'neutral']) {
      for (const name of [`--color-surface-${s}`, `--color-text-on-${s}`, `--color-text-${s}`, `--color-surface-${s}-subtle`, `--color-border-${s}`]) assert.ok(names.includes(name), name);
    }
    for (const name of ['default', 'hover', 'active'].map((s) => `--color-action-primary${s === 'default' ? '' : `-${s}`}`)) assert.ok(names.includes(name));
    for (const name of ['--color-action-disabled', '--color-focus-ring', '--color-surface-selected', '--color-border-selected']) assert.ok(names.includes(name));
  });

  test('default, hover and active can be told apart in every theme', () => {
    for (const seed of ['#0b5fff', '#ffe600', '#000000', '#ffffff']) {
      const q = buildPalette({ seed, strategy: 'conventional' });
      for (const t of THEMES) {
        const [a, b, c] = ['', '-hover', '-active'].map((s) => q.primitives[q.themes[t][`--color-action-primary${s}`]]);
        assert.ok(separation(a, b) >= 0.02 && separation(b, c) >= 0.02, `${seed} ${t}: ${a} ${b} ${c}`);
      }
    }
  });

  test('the high-contrast themes reach 7:1 for text', () => {
    const rows = checkPalette(tokenMaps(p), toManifest(p)).contrast.filter((r) => r.theme === 'hc' && r.kind === 'text');
    assert.ok(rows.length > 5 && rows.every((r) => r.min === 7 && r.ratio >= 7));
  });

  test('the JSON is in the Design Tokens Community Group shape', () => {
    const d = out();
    node(GENERATE, '--seed', '#0b5fff', '--strategy', 'separated', '--out', d);
    const json = JSON.parse(fs.readFileSync(path.join(d, 'palette.tokens.json'), 'utf8'));
    const seed = json.primitive.brand.seed;
    assert.equal(seed.$type, 'color');
    assert.equal(seed.$value.colorSpace, 'srgb');
    assert.equal(seed.$value.hex, '#0b5fff');
    assert.ok(seed.$value.components.every((c) => c >= 0 && c <= 1));
    assert.match(json.light['color-action-primary'].$value, /^\{primitive\.brand\./);
  });

  test('the same input gives the same bytes', () => {
    const [a, b] = [out(), out()];
    for (const d of [a, b]) node(GENERATE, '--seed', '#7a1fa2', '--strategy', 'harmonised', '--out', d);
    for (const f of fs.readdirSync(a)) assert.equal(fs.readFileSync(path.join(a, f), 'utf8'), fs.readFileSync(path.join(b, f), 'utf8'));
  });
});

describe('the person chooses', () => {
  test('without --out it compares the options and writes nothing', () => {
    const cwd = out();
    fs.mkdirSync(cwd);
    const r = spawnSync(process.execPath, [GENERATE, '--seed', '#0b5fff'], { encoding: 'utf8', cwd });
    assert.equal(r.status, 0, r.stderr);
    for (const s of STRATEGIES) assert.match(r.stdout, new RegExp(`^${s}\\b`, 'm'));
    assert.match(r.stdout, /closest states/);
    assert.deepEqual(fs.readdirSync(cwd), []);
  });
  test('the widest-separation option is the widest, and the options differ', () => {
    const min = (strategy) => buildPalette({ seed: '#c2185b', strategy }).summary.separation.distance;
    assert.ok(min('separated') >= min('conventional') && min('separated') >= min('harmonised'));
    const solids = STRATEGIES.map((s) => { const q = buildPalette({ seed: '#c2185b', strategy: s }); return q.primitives[q.themes.light['--color-surface-info']] + q.primitives[q.themes.light['--color-surface-danger']]; });
    assert.equal(new Set(solids).size, 3);
  });
  test('--out needs one strategy', () => {
    const d = out();
    assert.equal(node(GENERATE, '--seed', '#0b5fff', '--out', d).status, 2);
    assert.equal(fs.existsSync(d), false);
  });
  test('the preview shows the options, loads nothing and runs nothing', () => {
    const f = `${out()}.html`;
    assert.equal(node(GENERATE, '--seed', '#0b5fff', '--preview', f).status, 0);
    const html = fs.readFileSync(f, 'utf8');
    for (const s of [...STRATEGIES, 'deutan', 'Error', 'Success']) assert.ok(html.includes(s), s);
    assert.doesNotMatch(html, /<script|https?:|@import|url\(/i);
    assert.match(html, /<html lang="en">/);
  });
});

test('a seed it cannot use exits 2 and says why', () => {
  for (const seed of ['blurple', '#12', 'rgb(0 0 0 / .5)', 'oklch(0.7 0.4 150)']) {
    const r = node(GENERATE, '--seed', seed);
    assert.equal(r.status, 2, seed);
    assert.match(r.stderr, /seed/);
  }
  assert.equal(node(GENERATE).status, 2);
  assert.equal(node(GENERATE, '--seed', '#0b5fff', '--strategy', 'nope').status, 2);
  assert.equal(node(GENERATE, '--seed', '#0b5fff', '--state', 'oops=#fff').status, 2);
});
