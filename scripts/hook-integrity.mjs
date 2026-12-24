#!/usr/bin/env node
/**
 * Check or regenerate every plugin's `hooks/integrity.json` (ROADMAP M07).
 *
 *   node scripts/hook-integrity.mjs            # check; exit 1 and name each drifted file
 *   node scripts/hook-integrity.mjs --write    # regenerate after the change has been reviewed
 *
 * Regenerating is a statement that the hook code as it now stands has been read. Run it in the
 * release step of `.foundry/runbooks/publish-release.md`, never to make a red validator green.
 * This script is itself pinned (under `checkers` in emberdoor-core's manifest), and
 * `scripts/validate-assets.mjs` warns about every pin that differs from the manifest at HEAD.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkIntegrity, writeManifest } from '../plugins/emberdoor-core/lib/integrity.mjs';
import { pluginFolders } from '../plugins/emberdoor-core/lib/plugins.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGINS = path.join(ROOT, 'plugins');
const write = process.argv.includes('--write');

let failed = 0;
for (const name of pluginFolders(PLUGINS)) {
  const dir = path.join(PLUGINS, name);
  if (write) {
    try {
      const file = writeManifest(dir, { repoRoot: ROOT });
      if (file) console.log(`  wrote ${path.relative(ROOT, file)}`);
    } catch (e) {
      failed += 1;
      console.log(`  ✗ plugins/${name}: ${e.message}`);
    }
    continue;
  }
  const r = checkIntegrity(dir, { repoRoot: ROOT });
  if (r.status === 'no-hooks') continue;
  if (r.status === 'match') { console.log(`  ok   plugins/${name}: match (${r.files} files, ${r.entries} entries)`); continue; }
  failed += 1;
  for (const p of r.problems) console.log(`  ✗ plugins/${name}/${p.file}: ${r.status} — ${p.message}`);
}
if (failed && !write) console.log('\nReview the change, then regenerate with: node scripts/hook-integrity.mjs --write');
process.exitCode = failed ? 1 : 0;
