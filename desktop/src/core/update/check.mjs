/** One check, from the signed file to the file on disk. `set` publishes each step; the answer is `{ path, file }`, the verified file and what the list says of it. */
import { CHANNELS, readManifest } from './manifest.mjs';
import { offerFrom } from './policy.mjs';
import { UpdateProblem } from './problem.mjs';

/** How far ahead of this computer's clock a manifest may be dated. */
const AHEAD_MS = 48 * 60 * 60 * 1000;

/**
 * Signature first, then the content; an older file than one already seen is not believed. One dated in
 * the future is refused too, or it would make every honest one after it look old, for good. No list is older than the
 * app itself, `built`: that holds where nothing was seen yet. One that is past its own date says nothing any more, and
 * neither does one that was there and is gone: the app then does not claim to be up to date.
 */
async function readFeed({ feed, verify, built, now = Date.now }, prefs, channel) {
  const { seen } = prefs.get();
  let answer;
  try { answer = await feed(channel); } catch (error) {
    if (error.reason !== 'unavailable') throw error;
    if (seen[channel]) throw new UpdateProblem('gone');
    return null;
  }
  if (!verify(answer.text, answer.signature)) throw new UpdateProblem('bad-signature');
  const manifest = readManifest(answer.text, channel);
  const latest = now() + AHEAD_MS;
  if (Date.parse(manifest.released) > latest) throw new UpdateProblem('clock');
  // A date in the future that is stored already says nothing.
  const dates = [seen[channel], built].map((date) => Date.parse(date ?? 0)).filter((date) => date <= latest);
  if (dates.some((date) => Date.parse(manifest.released) < date)) throw new UpdateProblem('stale');
  if (now() >= Date.parse(manifest.expires)) throw new UpdateProblem('expired');
  await prefs.keep({ seen: { ...seen, [channel]: manifest.released } });
  return manifest;
}

async function readFeeds(ports, prefs) {
  const manifests = [];
  for (const channel of prefs.get().channel === 'beta' ? CHANNELS : ['stable']) manifests.push(await readFeed(ports, prefs, channel));
  const read = manifests.filter(Boolean);
  if (read.length === 0) throw new UpdateProblem('unavailable');
  return read;
}

export async function runCheck(ports, prefs, { manual, set }) {
  const { current, target, bucket, downloads, install } = ports;
  set({ phase: 'checking' });
  const read = await readFeeds(ports, prefs);
  const { offer, installedWithdrawn } = offerFrom(read, { current, target, bucket: bucket(read.map((m) => m.version)), manual });
  if (!offer) {
    await downloads.clear();
    // The list that says the least about today: the older of the two.
    set({ phase: 'current', withdrawn: installedWithdrawn, asOf: read.map((m) => m.released).toSorted()[0] });
    return null;
  }
  const about = { version: offer.version, notes: offer.notes, withdrawn: installedWithdrawn };
  // Until builds are signed the app only says that there is a newer version: the person downloads it.
  if (install.mode === 'notice') { set({ ...about, phase: 'available' }); return null; }
  const blocked = await install.blocked();
  if (blocked) { set({ ...about, phase: 'blocked', reason: blocked }); return null; }
  set({ ...about, phase: 'downloading' });
  const file = offer.files[target];
  const path = await downloads.fetch(offer.version, file);
  set({ ...about, phase: install.mode === 'restart' ? 'ready' : 'downloaded' });
  return { path, file };
}
