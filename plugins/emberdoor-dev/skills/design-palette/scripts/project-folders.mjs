// Emberdoor: the folders in which a project says that no interface is written. Apache-2.0. Node >= 22, standard library only.
//
// .emberdoor/config.json: { "architecture": { "foldersWithoutInterface": ["backend", "tools/import"] } }
// Paths of folders, from the root of the project. No wildcard, and never the whole project. A check leaves them out and says so.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { hasState, stateFiles } from '../../../lib/state-folders.mjs';

const KEY = 'architecture.foldersWithoutInterface';
const STYLED = /\.(css|scss|sass|less|pcss|postcss|styl|html?|xhtml|vue|svelte|astro)$/i;

/** The root of the project that holds `folder`: the nearest folder with settings, not above the repository. */
function projectOf(folder) {
  for (let dir = folder; ; dir = path.dirname(dir)) {
    if (hasState(dir)) return dir;
    if (existsSync(path.join(dir, '.git')) || path.dirname(dir) === dir) return null;
  }
}
function listed(file) {
  let settings;
  try { settings = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { throw new Error(`${file}: config.json could not be read (${e.message})`); }
  const list = settings?.architecture?.foldersWithoutInterface;
  if (list === undefined) return [];
  if (!Array.isArray(list)) throw new Error(`${KEY} in ${file} must be a list of folders`);
  return list.map((entry) => {
    const folder = typeof entry === 'string' ? path.posix.normalize(entry.trim().replaceAll('\\', '/')).replace(/\/+$/, '') : '';
    if (!entry || !folder || folder === '.' || folder.startsWith('..') || path.isAbsolute(entry) || /^[a-z]:/i.test(folder) || /[*?[\]{}]/.test(folder)) throw new Error(`${KEY} in ${file}: ${JSON.stringify(entry)} is not a folder inside the project`);
    return folder;
  });
}

/** `{ excluded(file), report(), line() }` for the files of `root`. It throws when the setting cannot be used. */
export function projectFolders(root) {
  const project = projectOf(path.resolve(root));
  const files = project ? stateFiles(project, 'config.json').filter((f) => existsSync(f)) : [];
  const lists = files.map(listed);
  // With more than one folder of settings, only what each of them names is left out.
  const folders = [...new Set(lists[0] ?? [])].filter((f) => lists.every((l) => l.includes(f)));
  const seen = new Map(folders.map((f) => [f, { files: 0, styled: 0 }]));
  const base = project ? path.relative(realpathSync(project), realpathSync(root)).split(path.sep).join('/') : '';
  const report = () => [...seen].map(([folder, n]) => ({ folder, ...n, exists: existsSync(path.join(project, folder)) }));
  return {
    excluded(file) {
      const full = base ? `${base}/${file}` : file;
      const home = folders.find((f) => full.replace(/\/$/, '') === f || full.startsWith(`${f}/`));
      if (!home) return false;
      const n = seen.get(home);
      seen.set(home, { files: n.files + 1, styled: n.styled + (STYLED.test(file) ? 1 : 0) });
      return true;
    },
    report,
    line: () => (folders.length ? `Excluded by the project (${KEY} in ${path.relative(project, files[0])}): ${report().map((r) => `${r.folder} (${r.exists ? `${r.files} file${r.files === 1 ? '' : 's'}${r.styled ? `, ${r.styled} of them a stylesheet or a page` : ''}` : 'no such folder: look at the setting'})`).join(', ')}` : null),
  };
}
