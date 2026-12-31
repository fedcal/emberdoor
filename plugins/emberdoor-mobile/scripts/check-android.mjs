#!/usr/bin/env node
// check-android.mjs [project folder] [--on YYYY-MM-DD] [--json]
// K-A1 to K-A10. 0: no defect. 1: defects. 2: could not measure. Reads repository files and git's
// list of tracked files; writes nothing.
import path from 'node:path';
import { main } from '../lib/cli.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { listFiles } from '../lib/files.mjs';
import { checkTargetSdk } from '../lib/android-gradle.mjs';
import { checkManifests, readManifests } from '../lib/android-manifest.mjs';
import { defect, review, unmeasured } from '../lib/report.mjs';
import { runGit } from '../lib/safe-git.mjs';

const KEYS = /(^|\/)(key\.properties|[^/]+\.(jks|keystore))$/;
const NOT_LOOKED_AT = 'the merged manifest and what libraries add to it; the built bundle and its signature; Gradle logic; the Play Console; anything on a device.';

/** K-A10. Git's own list: a key that is on disk and not tracked is where it should be. */
function checkKeys(report, root, files) {
  let tracked;
  try {
    tracked = runGit(root, ['ls-files', '-z']).split('\0');
  } catch {
    if (files.some((f) => KEYS.test(f))) unmeasured(report, 'K-A10', root, 'there are key files and git cannot say whether they are tracked (not a git repository)');
    return;
  }
  for (const file of tracked.filter((f) => KEYS.test(f))) {
    const name = path.posix.basename(file);
    // The React Native and Flutter tooling signs debug builds with this well-known name.
    if (name === 'debug.keystore') review(report, 'K-A10', file, `${name} is tracked by git: a debug key if it is the template one, and it must never sign a release`);
    else defect(report, 'K-A10', file, `${name} is tracked by git: whoever reads the repository has it`);
  }
}

export function check(report, { target, on }) {
  const files = listFiles(report, target);
  if (!files.some((f) => /(^|\/)(AndroidManifest\.xml|build\.gradle(\.kts)?)$/.test(f))) {
    unmeasured(report, 'K-A1', target, 'no Android project here: no AndroidManifest.xml and no build.gradle');
    return;
  }
  const manifests = readManifests(report, target, files);
  const level = checkTargetSdk(report, target, files, manifests, on);
  checkManifests(report, target, files, manifests, { on, target: level });
  checkKeys(report, target, files);
}

if (startedDirectly(import.meta.url)) main({ title: 'Android checks K-A1 to K-A10', notLookedAt: NOT_LOOKED_AT, check });
