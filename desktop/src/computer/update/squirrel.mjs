/**
 * Hands a verified zip to Squirrel.Mac, through Electron's autoUpdater, with a feed that is a file on
 * this disk. Squirrel then checks that the new app carries the same code signature as this one.
 * Not tried: it needs two signed builds. https://www.electronjs.org/docs/latest/api/auto-updater
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeJson } from '../files.mjs';

/** Squirrel.Mac exists on macOS only, so the path is always one of macOS. */
export function squirrelFeed(zip, version) {
  const url = pathToFileURL(zip, { windows: false }).href;
  return { currentRelease: version, releases: [{ version, updateTo: { version, url, name: version, notes: '', pub_date: new Date(0).toISOString() } }] };
}

export async function installWithSquirrel({ autoUpdater, zip, version }) {
  const feed = path.join(path.dirname(zip), 'feed.json');
  await writeJson(feed, squirrelFeed(zip, version));
  await new Promise((resolve, reject) => {
    autoUpdater.once('error', reject);
    autoUpdater.once('update-not-available', () => reject(new Error('the system found nothing to install')));
    autoUpdater.once('update-downloaded', resolve);
    autoUpdater.setFeedURL({ url: pathToFileURL(feed).href, serverType: 'json' });
    autoUpdater.checkForUpdates();
  });
  autoUpdater.quitAndInstall();
}
