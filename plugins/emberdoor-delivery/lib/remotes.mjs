/**
 * The repositories this folder comes from, read from git's own configuration file.
 *
 *   remotesOf(root, kernel) -> ['owner/name', ...]   empty when there is no repository or nothing was understood
 *   sameRepository(name, remotes)            whether one of them is `name`
 *
 * An address may hold a user and a password: only the path after the host leaves this file.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The text of one of git's own files, or '' when it cannot be read. */
function textOf(file, kernel) {
  try { return kernel.readPlain(file); } catch { return ''; }
}

/** The folder that holds the configuration, for a clone, a worktree and a folder inside either. */
function gitFolder(root, kernel) {
  for (let dir = path.resolve(root); ; dir = path.dirname(dir)) {
    const at = path.join(dir, '.git');
    let stat = null;
    try { stat = fs.statSync(at); } catch { /* look further up */ }
    if (stat?.isDirectory()) return at;
    if (stat?.isFile()) {
      const link = /^gitdir: (.+?)\r?\n?$/.exec(textOf(at, kernel))?.[1];
      if (!link) return null;
      const own = path.resolve(dir, link);
      const common = textOf(path.join(own, 'commondir'), kernel).trim();
      return common ? path.resolve(own, common) : own;
    }
    if (path.dirname(dir) === dir) return null;
  }
}

/** The path of an address without its host, its user and `.git`; null for a folder of this machine. */
function pathOf(address) {
  const scp = /^(?:[^/@]+@)?[^/:]{2,}:(?!\/\/)(.+)$/.exec(address)?.[1];
  let at = scp ?? null;
  if (at === null) {
    try {
      const url = new URL(address);
      if (!['https:', 'http:', 'ssh:', 'git:'].includes(url.protocol)) return null;
      at = decodeURIComponent(url.pathname);
    } catch { return null; }
  }
  const parts = at.split('/').filter((s) => s && s !== '_git').join('/').replace(/\.git$/, '');
  return parts.includes('/') ? parts : null;
}

export function remotesOf(root, kernel) {
  const folder = gitFolder(root, kernel);
  const text = folder ? textOf(path.join(folder, 'config'), kernel) : '';
  if (!text) return [];
  const found = [];
  let inRemote = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*\[/.test(line)) inRemote = /^\s*\[remote\s/i.test(line);
    const url = inRemote && /^\s*url\s*=\s*"?([^"\s]+)"?\s*$/i.exec(line)?.[1];
    if (url) found.push(pathOf(url));
  }
  return [...new Set(found.filter(Boolean))];
}

export function sameRepository(name, remotes) {
  const asked = name.toLowerCase();
  return remotes.some((r) => r.toLowerCase() === asked || r.toLowerCase().endsWith(`/${asked}`));
}
