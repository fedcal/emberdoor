/** The only names a release may offer to the updater, by system. The app and the release scripts both read them here. */
import { APP } from '../identity.mjs';

export const PACKAGES = Object.freeze([
  ['darwin-arm64', (v) => `${APP.file}-${v}-mac-arm64.zip`],
  ['linux-x64', (v) => `${APP.slug}_${v}_amd64.deb`],
]);

/** The name of the package of a version, or null for a system that this app knows no package of. */
export const nameFor = (target, version) => PACKAGES.find(([known]) => known === target)?.[1](version) ?? null;
