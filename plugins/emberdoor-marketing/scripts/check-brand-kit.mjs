#!/usr/bin/env node
// Does every file the brand kit names exist, and does every identity file have a rights row?
//
//   node check-brand-kit.mjs [--kit marketing/brand-kit.json] [--root <project>]
//
// { "nameRules": "<file>", "tokens": "<file>", "voice": "<file>", "identity": [ "<logo, font, image>" ] }
import fs from 'node:fs';
import path from 'node:path';
import { check, isText } from '../lib/inputs.mjs';
import { stateBase } from '../lib/state-folders.mjs';

check(import.meta.url, {
  title: 'brand kit',
  values: ['kit'],
  notCovered: 'what the files say, and whether a licence allows a use.',
}, ({ args, root, config, json, found, missing }) => {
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
});
