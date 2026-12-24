/** One check, from the signed file to the file on disk. `set` publishes each step; the answer is the verified file. */
import { CHANNELS, readManifest } from './manifest.mjs';
import { offerFrom } from './policy.mjs';
import { UpdateProblem } from './problem.mjs';

/** Signature first, then the content; an older file than one already seen is not believed. */
async function readFeed({ feed, verify }, prefs, channel) {
  let answer;
  try { answer = await feed(channel); } catch (error) {
    if (error.reason === 'unavailable') return null;
    throw error;
  }
  if (!verify(answer.text, answer.signature)) throw new UpdateProblem('bad-signature');
  const manifest = readManifest(answer.text, channel);
  const { seen } = prefs.get();
  if (Date.parse(manifest.released) < Date.parse(seen[channel] ?? 0)) throw new UpdateProblem('stale');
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
  const file = await downloads.fetch(offer.version, offer.files[target]);
  set({ ...about, phase: install.mode === 'restart' ? 'ready' : 'downloaded' });
  return file;
}
