/**
 * Hands a verified zip to Squirrel.Mac, through Electron's autoUpdater, with a feed that is a file on
 * this disk. Squirrel then checks that the new app carries the same code signature as this one.
 * Not tried: it needs two signed builds. https://www.electronjs.org/docs/latest/api/auto-updater
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function squirrelFeed(zip, version) {
  const url = pathToFileURL(zip).href;
  return { currentRelease: version, releases: [{ version, updateTo: { version, url, name: version, notes: '', pub_date: new Date(0).toISOString() } }] };
}

export async function installWithSquirrel({ autoUpdater, zip, version }) {
  const feed = path.join(path.dirname(zip), 'feed.json');
  await writeFile(feed, JSON.stringify(squirrelFeed(zip, version)), { mode: 0o600 });
  await new Promise((resolve, reject) => {
    autoUpdater.once('error', reject);
    autoUpdater.once('update-not-available', () => reject(new Error('the system found nothing to install')));
    autoUpdater.once('update-downloaded', resolve);
    autoUpdater.setFeedURL({ url: pathToFileURL(feed).href, serverType: 'json' });
    autoUpdater.checkForUpdates();
  });
  autoUpdater.quitAndInstall();
}
