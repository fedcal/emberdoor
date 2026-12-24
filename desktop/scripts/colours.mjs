#!/usr/bin/env node
/**
 * Writes src/ui/colours.mjs: the palette as plain values, which every React Native platform can use.
 * Run it after changing the seed. The palette comes from Emberdoor's own design-palette skill.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SEED = '#a8481c';
const STRATEGY = 'conventional';
const at = (name) => fileURLToPath(new URL(name, import.meta.url));

const directory = mkdtempSync(path.join(os.tmpdir(), 'emberdoor-colours-'));
try {
  execFileSync(process.execPath, [at('../../plugins/emberdoor-dev/skills/design-palette/scripts/generate-palette.mjs'), '--seed', SEED, '--strategy', STRATEGY, '--out', directory], { stdio: 'ignore' });
  const { $schema, primitive, ...themes } = JSON.parse(readFileSync(path.join(directory, 'palette.tokens.json'), 'utf8'));
  const resolve = (value) => value.replace(/^\{primitive\.(\w+)\.(\w+)\}$/, (_, family, step) => primitive[family][step].$value.hex);
  const theme = ([name, roles]) => `  '${name}': {\n${Object.entries(roles).map(([role, { $value }]) => `    '${role.replace(/^color-/, '')}': '${resolve($value)}',`).join('\n')}\n  },`;
  writeFileSync(at('../src/ui/colours.mjs'), `/** Made by scripts/colours.mjs from the seed ${SEED}, strategy "${STRATEGY}". Edit the seed, not this file. */\nexport const COLOURS = {\n${Object.entries(themes).map(theme).join('\n')}\n};\n`);
} finally { rmSync(directory, { recursive: true, force: true }); }
