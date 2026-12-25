/** check-palette.mjs, run as a process (REQ-CRAFT-004 to -006, -008, -009). */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'design-palette', 'scripts', 'check-palette.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-palette-check-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;

const cue = (icon, shape, label) => ({ icon, shape, label });
/** A small palette that passes: three states, one theme. */
const good = () => ({
  tokens: { light: { '--page': '#ffffff', '--ok': '#0c8462', '--warn': '#c08400', '--bad': '#8a1026', '--on': '#ffffff', '--on-warn': '#000000' } },
  pairs: [
    { foreground: '--on', background: '--ok' },
    { foreground: '--on', background: '--bad' },
    { foreground: '--on-warn', background: '--warn' },
    { foreground: '--warn', background: '--page', kind: 'non-text' },
  ],
  states: {
    success: { solid: '--ok', cue: cue('check', 'circle', 'Done') },
    warning: { solid: '--warn', cue: cue('exclamation', 'triangle', 'Warning') },
    error: { solid: '--bad', cue: cue('cross', 'octagon', 'Error') },
  },
});

function run(manifest, { css, args = [] } = {}) {
  const base = path.join(dir, `c${n += 1}`);
  fs.mkdirSync(base);
  const man = path.join(base, 'm.json');
  fs.writeFileSync(man, typeof manifest === 'string' ? manifest : JSON.stringify(manifest));
  const files = css ? [path.join(base, 't.css')] : [];
  if (css) fs.writeFileSync(files[0], css);
  const r = spawnSync(process.execPath, [SCRIPT, ...files, '--manifest', man, '--json', path.join(base, 'r.json'), ...args], { encoding: 'utf8' });
  const rep = path.join(base, 'r.json');
  return { code: r.status, all: r.stdout + r.stderr, json: fs.existsSync(rep) ? JSON.parse(fs.readFileSync(rep, 'utf8')) : null };
}

describe('check-palette: the three exit codes', () => {
  test('a sound palette exits 0 and says the simulation is a model', () => {
    const r = run(good());
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /model/);
    assert.match(r.all, /tritan.*approximation/i);
  });

  test('it reads the values from CSS too, for every theme', () => {
    const { tokens, ...rest } = good();
    const body = Object.entries(tokens.light).map(([k, v]) => `${k}:${v}`).join(';');
    assert.equal(run(rest, { css: `:root{${body}}` }).code, 0);
    const r = run(rest, { css: `:root{${body}}[data-theme='dark']{--ok:#8a1026}` });
    assert.equal(r.code, 1);
    assert.match(r.all, /\[dark\] success and error/);
  });

  test('what it cannot measure exits 2 and is named', () => {
    const cases = [
      ['{', /JSON/],
      [{ ...good(), states: undefined }, /states/],
      [{ ...good(), states: { error: good().states.error } }, /two states/],
      [{ ...good(), pairs: [] }, /pairs/],
      [{ ...good(), tokens: {} }, /theme/],
      [{ ...good(), tokens: { light: { ...good().tokens.light, '--bad': 'color-mix(in srgb, red, blue)' } } }, /--bad/],
    ];
    for (const [m, why] of cases) {
      const r = run(m);
      assert.equal(r.code, 2, r.all);
      assert.match(r.all, why);
    }
    assert.equal(spawnSync(process.execPath, [SCRIPT, '--manifest', path.join(dir, 'none.json')]).status, 2);
    assert.equal(spawnSync(process.execPath, [SCRIPT]).status, 2);
  });
});

describe('check-palette: separation', () => {
  const withSolids = (solids) => {
    const m = good();
    m.tokens.light = { ...m.tokens.light, ...solids };
    m.pairs = [{ foreground: '--on-warn', background: '--page' }];
    return m;
  };
  test('a red and a green of equal lightness are a finding for deutan vision', () => {
    // Both are OKLCH lightness 0.58, chroma 0.15, hue 28 and 142.
    const r = run(withSolids({ '--ok': '#3f8f3c', '--bad': '#c14b42' }));
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /success and error.*deutan.*0\.\d{3}/);
    assert.doesNotMatch(r.all, /TOO CLOSE.*success and error.*typical/);
  });
  test('the limit is the project\'s to raise, a person\'s to lower, and a nonsense limit is not a limit', () => {
    const m = withSolids({ '--ok': '#3f8f3c', '--bad': '#c14b42' });
    // Raising needs nobody; lowering needs a person, a date and a reason (review M5).
    assert.equal(run({ ...m, separation: { min: 0.001 } }).code, 2);
    assert.equal(run({ ...m, separation: { min: 0.001, loweredBy: { person: 'A. Designer', date: '2026-12-17', reason: 'states always carry a word' } } }).code, 0);
    assert.equal(run({ ...m, separation: { min: 0.5 } }).code, 1);
    assert.equal(run({ ...m, separation: { min: 'low' } }).code, 2);
    assert.equal(run({ ...m, separation: { min: 0 } }).code, 2);
  });
});

describe('check-palette: colour is never the only carrier', () => {
  const withCue = (f) => { const m = good(); f(m.states); return m; };
  test('a state with no cue is a finding', () => {
    const r = run(withCue((s) => { delete s.error.cue; }));
    assert.equal(r.code, 1);
    assert.match(r.all, /error.*1\.4\.1/);
  });
  test('two states that only colour tells apart are a finding', () => {
    const same = cue('dot', 'circle');
    const r = run(withCue((s) => { s.success.cue = same; s.error.cue = same; }));
    assert.equal(r.code, 1);
    assert.match(r.all, /success and error/);
  });
  test('the same icon with different words is enough', () => {
    assert.equal(run(withCue((s) => { s.success.cue = cue('dot', 'circle', 'Done'); s.error.cue = cue('dot', 'circle', 'Failed'); })).code, 0);
  });
  test('no cue data at all is not a pass', () => {
    const r = run(withCue((s) => Object.values(s).forEach((x) => { delete x.cue; })));
    assert.equal(r.code, 2);
  });
});

test('exempt pairs are printed with their ratio and never judged', () => {
  const m = good();
  m.tokens.light['--off'] = '#bbbbbb';
  m.exempt = [{ foreground: '--off', background: '--page', why: 'inactive control' }];
  const r = run(m);
  assert.equal(r.code, 0);
  assert.match(r.all, /--off.*1\.9\d:1.*inactive control/);
});
