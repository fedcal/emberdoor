#!/usr/bin/env node
/**
 * Writes src/data/build.json, which lets the packaged app look for updates. Only the release workflow
 * runs it, for a tag; a build without the file says it is unsigned and leaves itself alone.
 *
 *   mark.mjs direct   downloaded from the release page: the app says when there is a newer version
 *   mark.mjs direct auto   it also downloads and installs it: only for signed builds, once tried, and only on macOS. On
 *                          Linux the person opens the file later, and something else may have changed it by then
 *   mark.mjs store    delivered by a store, which updates it: the app's updater stays off
 *
 * It writes when the build was made too: the app believes no list of versions that is older than itself.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** What build.json says, or an error with why this build may not be marked so. */
export function markOf([distribution, install = 'notice'], { platform = process.platform, now = new Date() } = {}) {
  if (!['direct', 'store'].includes(distribution) || !['notice', 'auto'].includes(install)) throw Object.assign(new Error('say how this build is distributed: direct or store'), { exit: 2 });
  if (install === 'auto' && (platform !== 'darwin' || distribution === 'store')) throw Object.assign(new Error('only an app for macOS, not from a store, may install its updates'), { exit: 1 });
  return { release: true, distribution, install, built: now.toISOString() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const mark = markOf(process.argv.slice(2));
    writeFileSync(new URL('../../src/data/build.json', import.meta.url), `${JSON.stringify(mark)}\n`);
    console.log(`this build is marked as a release, distributed ${mark.distribution === 'store' ? 'by a store' : 'directly'}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = error.exit ?? 2;
  }
}
