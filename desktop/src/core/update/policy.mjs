/** Which of the versions read is offered to this installation, if any. */
import { compareVersions } from './version.mjs';

const isLater = (manifest, current) => compareVersions(manifest.version, current) > 0;

/**
 * `bucket` is a number from 0 to 99 that stays with this installation and is never sent: a staged
 * release with `rollout` 10 reaches the buckets 0 to 9. Asking by hand reaches any share above none.
 */
function reaches(manifest, { bucket, manual }) {
  return manual ? manifest.rollout > 0 : bucket < manifest.rollout;
}

export function offerFrom(manifests, { current, target, bucket, manual }) {
  const withdrawn = new Set(manifests.flatMap((m) => m.withdrawn));
  const offer = manifests
    .filter((m) => isLater(m, current) && !withdrawn.has(m.version) && m.files[target] && reaches(m, { bucket, manual }))
    .reduce((best, m) => (!best || compareVersions(m.version, best.version) > 0 ? m : best), null);
  return { offer, installedWithdrawn: withdrawn.has(current) };
}
