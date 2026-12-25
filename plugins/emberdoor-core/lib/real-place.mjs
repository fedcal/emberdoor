/**
 * Where a path really lands: the real path of what is there, or that of the nearest folder above it with the
 * missing names put back. A link that points at nothing yet is followed, since a write creates the file it names.
 *
 * Many paths of one command stand in the same folders, so each folder is asked of the disk once: a caller that
 * judges several paths gives the same `seen` for all of them. Node standard library only; never writes.
 */
import { step, stepDisk } from './judge-budget.mjs';
import fs from 'node:fs';
import path from 'node:path';

const MAX_HOPS = 40;

/** What was found out for one command: `places` by path, `roots` by folder. */
export const newPlaces = () => ({ places: new Map(), roots: new Map() });

/** Where a link at `p` points when nothing is there yet, null when `p` is no link. */
function linkTarget(p) {
  stepDisk();
  try {
    if (fs.lstatSync(p).isSymbolicLink()) return path.resolve(path.dirname(p), fs.readlinkSync(p));
  } catch { /* not there */ }
  return null;
}

/** The real path of a folder that is there, null when it is not. */
export function realRoot(dir, seen = newPlaces()) {
  if (!seen.roots.has(dir)) {
    stepDisk();
    let real = null;
    try { real = fs.realpathSync.native(dir); } catch { /* not there */ }
    seen.roots.set(dir, real);
  }
  return seen.roots.get(dir);
}

/** @returns {string|null} the absolute path a write to `file` lands on; null when nothing above it is there. */
export function realPlace(file, seen = newPlaces()) {
  const { places } = seen;
  const passed = []; // the paths looked at before a link was followed: what is found counts for them too
  const names = []; // the missing names, the last one first
  let cur = path.resolve(file);
  let hops = 0;
  let real = null;
  for (;;) {
    step(cur.length);
    if (hops === 0 && places.has(cur)) { real = places.get(cur); break; }
    if (hops === 0) passed.push({ at: cur, below: names.length });
    stepDisk();
    try { real = fs.realpathSync.native(cur); break; } catch { /* not there */ }
    const link = linkTarget(cur);
    if (link && hops < MAX_HOPS) { hops += 1; cur = link; continue; }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    names.push(path.basename(cur));
    cur = parent;
  }
  let place = real;
  for (let k = names.length; k >= 0; k -= 1) {
    if (k < names.length && place !== null) place = path.join(place, names[k]);
    while (passed.at(-1)?.below === k) places.set(passed.pop().at, place);
  }
  return place;
}
