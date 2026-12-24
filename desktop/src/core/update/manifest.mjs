/**
 * The file that says what the latest version is. It is read only after its signature was checked, and
 * it holds names, never addresses: where to download from is fixed in the app.
 */
import { UpdateProblem } from './problem.mjs';
import { isVersion } from './version.mjs';

export const CHANNELS = Object.freeze(['stable', 'beta']);
const LARGEST_FILE = 1024 ** 3;
const LONGEST_NOTES = 4000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** A list says until when it holds, or whoever stands between could show an old one for ever. This is the longest it may say. */
const LONGEST_DAYS = 366;
/** A file name and nothing else: no folder, no address, no leading dot or dash. */
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(?:zip|deb|exe|msix)$/;

const isText = (value) => typeof value === 'string' && value.length > 0 && value.length <= LONGEST_NOTES;
const isLater = (one, other) => { const ahead = Date.parse(one) - Date.parse(other); return ahead > 0 && ahead <= LONGEST_DAYS * DAY_MS; };
const isFile = (file) => NAME.test(file?.name ?? '') && Number.isSafeInteger(file.size) && file.size > 0 && file.size <= LARGEST_FILE && /^[0-9a-f]{64}$/.test(file.sha256 ?? '');

const RULES = [
  (m) => m.schema === 1,
  (m) => isVersion(m.version),
  (m) => typeof m.released === 'string' && !Number.isNaN(Date.parse(m.released)),
  (m) => typeof m.expires === 'string' && isLater(m.expires, m.released),
  (m) => Number.isInteger(m.rollout) && m.rollout >= 0 && m.rollout <= 100,
  (m) => Array.isArray(m.withdrawn) && m.withdrawn.every(isVersion),
  (m) => isText(m.notes?.en) && isText(m.notes?.it),
  (m) => /^\d+\.\d+\.\d+$/.test(m.plugins?.from ?? ''),
  (m) => Object.keys(m.files ?? {}).length > 0 && Object.values(m.files).every(isFile),
];

export function readManifest(text, channel) {
  let manifest;
  try { manifest = JSON.parse(text); } catch { throw new UpdateProblem('bad-manifest', 'not JSON'); }
  // A beta file served where the stable one was asked for is refused, whoever signed it.
  if (!manifest || manifest.channel !== channel || !RULES.every((rule) => rule(manifest))) throw new UpdateProblem('bad-manifest');
  return manifest;
}
