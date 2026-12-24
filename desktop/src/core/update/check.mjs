/** One check, from the signed file to the file on disk. `set` publishes each step; the answer is `{ path, file }`, the verified file and what the list says of it. */
import { CHANNELS, readManifest } from './manifest.mjs';
import { offerFrom } from './policy.mjs';
import { UpdateProblem } from './problem.mjs';

/** How far ahead of this computer's clock a manifest may be dated. */
const AHEAD_MS = 48 * 60 * 60 * 1000;

/**
 * Signature first, then the content; an older file than one already seen is not believed. One dated in
 * the future is refused too, or it would make every honest one after it look old, for good. One that is past its own
 * date says nothing any more: the app then does not claim to be up to date.
 */
async function readFeed({ feed, verify, now = Date.now }, prefs, channel) {
  let answer;
  try { answer = await feed(channel); } catch (error) {
    if (error.reason === 'unavailable') return null;
    throw error;
  }
  if (!verify(answer.text, answer.signature)) throw new UpdateProblem('bad-signature');
  const manifest = readManifest(answer.text, channel);
  const { seen } = prefs.get();
  const latest = now() + AHEAD_MS;
  if (Date.parse(manifest.released) > latest) throw new UpdateProblem('clock');
  const newest = Date.parse(seen[channel] ?? 0);
  if (Date.parse(manifest.released) < newest && newest <= latest) throw new UpdateProblem('stale');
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
    set({ phase: 'current', withdrawn: installedWithdrawn });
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
