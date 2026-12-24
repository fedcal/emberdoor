/** What the updater asks this computer: the organisation's setting, whether the app can be replaced, a share. */
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { APP } from '../../core/identity.mjs';
import { parseJson } from '../../core/parse-json.mjs';

/** Where the person's data lives. It follows the app's id, not its name, which may change. */
export const dataDirectory = (appData) => path.join(appData, APP.id);

/** The file an administrator writes to switch updates off for everybody on a computer. */
export function organisationFile(platform, env) {
  if (platform === 'darwin') return `/Library/Application Support/${APP.name}/policy.json`;
  if (platform === 'win32') return path.win32.join(env.ProgramData ?? env.PROGRAMDATA ?? 'C:\\ProgramData', APP.name, 'policy.json');
  return `/etc/${APP.slug}/policy.json`;
}

/** It can only switch updates off. A file that is there and cannot be understood switches them off too. */
export async function organisationForbids(file) {
  let text;
  try { text = await readFile(file, 'utf8'); } catch (error) { return error.code !== 'ENOENT'; }
  try { return parseJson(text).updates !== 'enabled'; } catch { return true; }
}

/** A macOS app opened from a disk image or a read-only folder cannot be replaced. */
export async function replaceable(executable) {
  const bundle = executable.slice(0, executable.indexOf('.app/') + '.app'.length);
  if (executable.includes('/AppTranslocation/') || executable.startsWith('/Volumes/')) return false;
  try {
    await Promise.all([access(bundle, constants.W_OK), access(path.posix.dirname(bundle), constants.W_OK)]);
    return true;
  } catch { return false; }
}

/** A number from 0 to 99 for a release, from a random name that `store` keeps on this computer and that is never sent. */
export async function createBucket(store) {
  let name = (await store.read())?.name;
  if (typeof name !== 'string') {
    name = randomUUID();
    await store.write({ name }).catch(() => {});
  }
  return (versions) => createHash('sha256').update(`${name} ${versions.join(' ')}`).digest().readUInt32BE(0) % 100;
}
