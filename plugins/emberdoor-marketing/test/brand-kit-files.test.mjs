// The brand kit points at the palette and the logo variants made by design-palette (ROADMAP M146, REQ-CRAFT-026),
// and a second palette file is found. The two makers of emberdoor-dev are run for real, on a temporary project.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { VARIANT_STAMP } from '../lib/brand-files.mjs';
import { put, run, tmp } from './helpers.mjs';

const MAKERS = fileURLToPath(new URL('../../emberdoor-dev/skills/design-palette/scripts/', import.meta.url));
const make = (script, args, cwd) => {
  const r = spawnSync(process.execPath, [path.join(MAKERS, script), ...args], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `${script}: ${r.stdout}${r.stderr}`);
};

const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path fill="#0b5fff" d="M0 0h10v10H0z"/></svg>\n';

/** A project with a palette and logo variants as the skill writes them, and a kit that points at them. */
function project() {
  const dir = tmp();
  put(dir, '.emberdoor/config.json', { marketing: {} });
  put(dir, 'brand/logo.svg', LOGO);
  make('generate-palette.mjs', ['--seed', '#0b5fff', '--strategy', 'conventional', '--out', 'src/styles'], dir);
  make('recolour-logo.mjs', ['brand/logo.svg', '--out', 'brand/variants', '--tokens', 'src/styles/palette.css'], dir);
  put(dir, 'brand/names.md', 'x');
  put(dir, 'brand/voice.json', {});
  const variants = fs.readdirSync(path.join(dir, 'brand/variants')).map((f) => `brand/variants/${f}`);
  const identity = ['brand/logo.svg', ...variants];
  put(dir, '.emberdoor/registers/asset-rights.json', { rows: identity.map((file) => ({ file })) });
  const kit = (over = {}) => put(dir, 'marketing/brand-kit.json', { nameRules: 'brand/names.md', tokens: 'src/styles/palette.tokens.json', voice: 'brand/voice.json', identity, ...over });
  kit();
  return { dir, kit, variants, identity, check: () => run('check-brand-kit.mjs', ['--root', dir]) };
}
const is = (r, code, text) => { assert.equal(r.code, code, r.out + r.err); if (text) assert.match(r.out, text); };

test('the stamp searched for is the one the maker writes', () => {
  assert.ok(fs.readFileSync(path.join(MAKERS, 'recolour-logo.mjs'), 'utf8').includes(`'${VARIANT_STAMP}'`));
});

test('a kit that names the palette and every variant that was made is clean, with either form of the palette', () => {
  const p = project();
  assert.ok(p.variants.length >= 3);
  is(p.check(), 0);
  p.kit({ tokens: 'src/styles/palette.css' });
  is(p.check(), 0);
});

test('a second palette file is found, wherever it lies', () => {
  for (const name of ['marketing/colours.json', 'src/theme/brand-palette.scss', 'design/tokens.json', 'web/colors.ts']) {
    const p = project();
    put(p.dir, name, '{ "a": "#112233", "b": "rgb(1, 2, 3)" }');
    is(p.check(), 1, new RegExp(`${name}[\\s\\S]*second palette file`));
  }
});

test('a file that only has the name, or lies with tests or dependencies, is not one', () => {
  const p = project();
  put(p.dir, 'src/colors.ts', 'export const names = ["red", "green"];');
  put(p.dir, 'node_modules/x/palette.css', 'a{color:#000000;background:#ffffff}');
  put(p.dir, 'test/fixtures/palette.css', 'a{color:#000000;background:#ffffff}');
  put(p.dir, 'src/styles/site.css', 'a{color:#000000;background:#ffffff}');
  is(p.check(), 0);
});

test('a variant the kit does not name is found', () => {
  const p = project();
  p.kit({ identity: p.identity.filter((f) => f !== p.variants[0]) });
  is(p.check(), 1, /logo variant that the kit does not name/);
});
