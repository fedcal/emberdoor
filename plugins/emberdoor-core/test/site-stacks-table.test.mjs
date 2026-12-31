// The stack table of start/limits.md is generated from the pack directories (ROADMAP M104):
// site/scripts/gen-stacks.mjs writes it, and a stack without a pack cannot be left out by hand.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { knownStacks } from '../lib/stack-packs/detect.mjs';
import { loadPacks } from '../lib/packs.mjs';
import { packSources } from '../lib/plugins.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const { stacksRegion, fillStacks, START, END } = await import(pathToFileURL(path.join(REPO, 'site', 'scripts', 'lib', 'stacks-table.mjs')).href);
const packs = loadPacks({ sources: packSources({ pluginsDir: path.join(REPO, 'plugins') }) }).packs
  .filter((p) => p.kind === 'stack').map((p) => ({ plugin: p.plugin, id: p.id, name: p.header.name }));

describe('start/limits stack table', () => {
  for (const loc of ['en', 'it']) {
    test(`${loc}: the committed page holds what the packs on disk say, with a row for every known stack`, () => {
      const page = fs.readFileSync(path.join(REPO, 'site', 'src', 'content', 'docs', loc, 'start', 'limits.md'), 'utf8').replace(/\r\n/g, '\n');
      const region = stacksRegion(loc, knownStacks(), packs);
      assert.equal(fillStacks(page, region), page);
      for (const s of knownStacks()) assert.ok(region.includes(`| ${s.name} | ${packs.some((p) => p.id === s.pack?.id) ? '`' : { en: 'no pack', it: 'nessun pacchetto' }[loc]}`), s.name);
    });
  }

  test('a pack that ships leaves the "no pack" rows, and one the list does not know gets a row', () => {
    const stacks = [{ id: 'go', name: 'Go', planned: 'M47', pack: { plugin: 'p', id: 'go' } }];
    assert.match(stacksRegion('en', stacks, []), /\| Go \| no pack \| {2}\| M47 \|/);
    assert.match(stacksRegion('en', [{ id: 'x', name: 'X', planned: null, detect: null }], []), /\| X \| no pack, not recognised \| {2}\| not planned \|/);
    assert.match(stacksRegion('en', stacks, [{ plugin: 'p', id: 'go', name: 'Go' }]), /\| Go \| `go` \| `p` \| shipped \|/);
    assert.match(stacksRegion('en', stacks, [{ plugin: 'q', id: 'zig', name: 'Zig' }]), /1 of 2 known stacks[\s\S]*\| Zig \| `zig` \| `q` \|/);
  });

  test('a page without the markers is an error', () => {
    assert.equal(fillStacks(`a\n${START}\nold\n${END}\n`, 'new'), `a\n${START}\n\nnew\n\n${END}\n`);
    assert.throws(() => fillStacks('none', 'x'), /markers/);
  });
});
