/**
 * May `emberdoor memory recall` read this project's session transcripts? Each person decides for themselves, in
 * `<Claude folder>/emberdoor/recall.json`: `{ "transcripts": ["/path/of/a/project"] }`. No file of a project counts, so
 * neither a colleague's commit nor a repository just cloned can switch it on.
 */
import fs from 'node:fs';
import path from 'node:path';
import { keyFolder } from '../corrections-key.mjs';
import { ignoreFolder } from '../fact-cache.mjs';
import { readInside, safeWrite } from '../safe-write.mjs';

const real = (p) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };
export const switchFile = () => path.join(keyFolder(), 'recall.json');

function projects() {
  const kept = JSON.parse(readInside(keyFolder(), switchFile()) ?? '{}');
  return Array.isArray(kept?.transcripts) ? kept.transcripts.filter((p) => typeof p === 'string') : [];
}

/** Off as well when the file cannot be read. */
export function transcriptsOn(root) {
  try { return projects().some((p) => real(p) === real(root)); } catch { return false; }
}

/** Throws when the file is there and cannot be read: what it says of other projects is not thrown away. */
export function switchTranscripts(root, on) {
  const others = projects().filter((p) => real(p) !== real(root));
  ignoreFolder(keyFolder(), keyFolder());
  safeWrite(keyFolder(), switchFile(), `${JSON.stringify({ transcripts: on ? [...others, real(root)] : others }, null, 2)}\n`, { mode: 0o600 });
}
