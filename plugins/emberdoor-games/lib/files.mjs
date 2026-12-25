// The files a Godot project ships, as far as the folder tells it: everything but hidden files,
// folders with a .gdignore, and what the project excludes with a reason. Links are not followed.
import fs from 'node:fs';
import path from 'node:path';

const TOKENS = /(\\\*|\*\*\/|\*\*|\*)/;

/** Which positions of the name can be reached after one star token, from the positions before it. */
function afterStar(token, name, reached) {
  const next = new Uint8Array(name.length + 1);
  let open = false;
  for (let i = 0; i <= name.length; i += 1) {
    if (token === '**/') {
      // Nothing, or anything that ends with a slash.
      next[i] = reached[i] || (open && name[i - 1] === '/') ? 1 : 0;
      open ||= Boolean(reached[i]);
    } else {
      open ||= Boolean(reached[i]);
      next[i] = open ? 1 : 0;
      if (token === '*' && name[i] === '/') open = false;
    }
  }
  return next;
}

/**
 * A matcher with the `test` of a regular expression and none of its backtracking: the time grows with
 * the length of the pattern times the length of the name, whatever the pattern says.
 */
export function globToRegExp(glob) {
  const tokens = glob.split(TOKENS).flatMap((part, i) => {
    if (i % 2) return [part === '\\*' ? { literal: '*' } : { star: part }];
    return [...part.split('')].map((literal) => ({ literal }));
  });
  return {
    test(name) {
      let reached = new Uint8Array(name.length + 1);
      reached[0] = 1;
      for (const { star, literal } of tokens) {
        if (star) reached = afterStar(star, name, reached);
        else {
          const next = new Uint8Array(name.length + 1);
          for (let i = 0; i < name.length; i += 1) if (reached[i] && name[i] === literal) next[i + 1] = 1;
          reached = next;
        }
      }
      return reached[name.length] === 1;
    },
  };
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
