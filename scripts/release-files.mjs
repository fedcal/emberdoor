#!/usr/bin/env node
/**
 * Writes the list of hashes that a release publishes and attests (ROADMAP M99): what
 * `emberdoor doctor --verify-release` compares an install with. Run by .github/workflows/release.yml
 * on the tagged commit; run by hand it only writes a file.
 *
 *   node scripts/release-files.mjs --out <file> [--commit <40 hex characters>]
 *
 * Exit 0 written, 2 wrong use or plugins that do not share one version.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildReleaseFiles } from '../plugins/emberdoor-core/lib/release-anchor.mjs';
import { pluginFolders } from '../plugins/emberdoor-core/lib/plugins.mjs';
import { visibleLine } from '../plugins/emberdoor-core/lib/printable.mjs';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'plugins');

function fail(why) {
  console.error(`release-files: ${visibleLine(why)}\nusage: node scripts/release-files.mjs --out <file> [--commit <sha>]`);
  process.exitCode = 2;
}

function main(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!['--out', '--commit'].includes(argv[i]) || !argv[i + 1]) return fail(`unexpected ${argv[i]}`);
    options[argv[i].slice(2)] = argv[i + 1];
  }
  if (!options.out) return fail('--out is missing');
  if (options.commit !== undefined && !/^[0-9a-f]{40}$/.test(options.commit)) return fail('--commit takes a full commit id');
  const plugins = pluginFolders(PLUGINS).map((name) => ({ name, root: path.join(PLUGINS, name) }));
  const versions = new Set(plugins.map((p) => JSON.parse(fs.readFileSync(path.join(p.root, '.claude-plugin', 'plugin.json'), 'utf8')).version));
  if (versions.size !== 1) return fail(`the plugins do not share one version: ${[...versions].join(', ')}`);
  const list = buildReleaseFiles(plugins, { version: [...versions][0], commit: options.commit ?? null });
  fs.writeFileSync(options.out, `${JSON.stringify(list, null, 2)}\n`);
  const count = Object.values(list.plugins).reduce((n, p) => n + Object.keys(p.files).length, 0);
  console.log(`${visibleLine(options.out)}: ${count} files of ${plugins.length} plugins, version ${list.version}`);
  return undefined;
}

main(process.argv.slice(2));
