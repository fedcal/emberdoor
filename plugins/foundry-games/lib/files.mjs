// The files a Godot project ships, as far as the folder tells it: everything but hidden files,
// folders with a .gdignore, and what the project excludes with a reason. Links are not followed.
import fs from 'node:fs';
import path from 'node:path';

export function globToRegExp(glob) {
  const source = glob.split(/(\\\*|\*\*\/|\*\*|\*)/).map((part) => {
    if (part === '**/') return '(?:.*/)?';
    if (part === '**') return '.*';
    if (part === '*') return '[^/]*';
    if (part === '\\*') return '\\*';
    return part.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }).join('');
  return new RegExp(`^${source}$`);
}

/** { files, links } with paths relative to root, written with forward slashes. */
export function listFiles(root, exclude = []) {
  const skip = exclude.map(globToRegExp);
  const files = [];
  const links = [];
  const walk = (dir, rel) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    if (rel && entries.some((e) => e.name === '.gdignore')) return;
    for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const name = rel ? `${rel}/${e.name}` : e.name;
      if (e.name.startsWith('.') || skip.some((re) => re.test(name))) continue;
      if (e.isSymbolicLink()) links.push(name);
      else if (e.isDirectory()) walk(path.join(dir, e.name), name);
      else files.push(name);
    }
  };
  walk(root, '');
  return { files, links };
}

export const extension = (file) => path.posix.extname(file).slice(1).toLowerCase();

/** 'asset' (with its kind), 'other' or 'unknown'. */
export function classify(file, types, extraOther = []) {
  const ext = extension(file);
  const kind = Object.keys(types.assets).find((k) => types.assets[k].includes(ext));
  if (kind) return { is: 'asset', kind };
  const base = path.posix.basename(file);
  const other = ext ? types.notAssets.includes(ext) || extraOther.includes(ext) : types.notAssetNames.includes(base);
  return { is: other ? 'other' : 'unknown' };
}
