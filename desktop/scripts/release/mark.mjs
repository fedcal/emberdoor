#!/usr/bin/env node
/**
 * Writes src/data/build.json, which lets the packaged app look for updates. Only the release workflow
 * runs it, for a tag; a build without the file says it is unsigned and leaves itself alone.
 *
 *   mark.mjs direct   downloaded from the release page: the app looks for its own updates
 *   mark.mjs store    delivered by a store, which updates it: the app's updater stays off
 */
import { writeFileSync } from 'node:fs';

const distribution = process.argv[2];
if (distribution !== 'direct' && distribution !== 'store') {
  console.error('say how this build is distributed: direct or store');
  process.exitCode = 2;
} else {
  writeFileSync(new URL('../../src/data/build.json', import.meta.url), `${JSON.stringify({ release: true, distribution })}\n`);
  console.log(`this build is marked as a release, distributed ${distribution === 'store' ? 'by a store' : 'directly'}`);
}
