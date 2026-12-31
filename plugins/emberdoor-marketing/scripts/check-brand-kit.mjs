#!/usr/bin/env node
// Does every file the brand kit names exist, and does every identity file have a rights row? Is the file it names
// as its tokens the only palette of the project, and are the logo variants that were made named by it?
//
//   node check-brand-kit.mjs [--kit marketing/brand-kit.json] [--root <project>]
//
// { "nameRules": "<file>", "tokens": "<file>", "voice": "<file>", "identity": [ "<logo, font, image>" ] }
//
// A second palette file is one named palette, colors or colours, or a *tokens.json, with colours in it, that is not
// the named one in another form. Folders of tests, builds, dependencies and names with a leading dot are not read.
import fs from 'node:fs';
import path from 'node:path';
import { brandFiles, paletteOf } from '../lib/brand-files.mjs';
import { check, isText } from '../lib/inputs.mjs';
import { stateBase } from '../lib/state-folders.mjs';

check(import.meta.url, {
  title: 'brand kit',
  values: ['kit'],
  notCovered: 'what the files say, and whether a licence allows a use.',
}, ({ args, root, config, json, found, missing, note }) => {
  const name = args.kit ?? config.paths?.brandKit ?? 'marketing/brand-kit.json';
  const kit = json(name);
  if (!kit) return;
  const identity = Array.isArray(kit.identity) ? kit.identity.filter(isText) : [];
  for (const part of ['nameRules', 'tokens', 'voice']) if (!isText(kit[part])) found(name, `names no "${part}" file`);
  if (!identity.length) found(name, 'names no identity file');
  const rights = path.relative(root, path.join(stateBase(root), 'registers', 'asset-rights.json'));
  const rows = identity.length ? json(rights) : null;
  const listed = new Set((rows?.rows ?? []).map((r) => r?.file));
  for (const file of [kit.nameRules, kit.tokens, kit.voice, ...identity].filter(isText)) {
    if (!fs.existsSync(path.resolve(root, file))) found(file, 'is named by the kit and does not exist');
    else if (identity.includes(file) && rows && !listed.has(file)) found(file, 'has no row in the asset rights register');
  }
  const { palettes, variants, unread } = brandFiles(root);
  const plain = (file) => path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  if (isText(kit.tokens)) {
    const named = paletteOf(plain(kit.tokens));
    for (const file of palettes.filter((f) => paletteOf(f) !== named)) found(file, `is a second palette file: the kit names ${plain(kit.tokens)}`);
  }
  const kept = new Set(identity.map(plain));
  for (const file of variants.filter((f) => !kept.has(f))) found(file, 'is a logo variant that the kit does not name');
  if (!variants.length && identity.some((f) => /\.svg$/i.test(f))) note('no logo variant was found: recolour-logo of emberdoor-dev writes them');
  for (const why of unread) missing('search for palette files', why);
});
