/** The person's own state folder: the recorded answers, and the empty folders that programs are started in. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function personalState({ home = os.homedir() } = {}) {
  return path.join(home, ...(process.platform === 'win32' ? ['AppData', 'Local'] : ['.local', 'state']), 'emberdoor');
}

/**
 * Calls `use(folder)` with a new empty folder that only this person can open (mkdtemp makes it 0700), then removes it.
 * Not the shared temporary folder: a program that loads code from where it stands would load what others left there.
 */
export function inPrivateFolder(seam, use) {
  const base = path.join(personalState(seam), 'run');
  fs.mkdirSync(base, { recursive: true, mode: 0o700 });
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(base), 'graph-'));
  const remove = () => fs.rmSync(dir, { recursive: true, force: true });
  let result;
  try { result = use(dir); } catch (err) { remove(); throw err; }
  if (typeof result?.then === 'function') return result.finally(remove);
  remove();
  return result;
}
