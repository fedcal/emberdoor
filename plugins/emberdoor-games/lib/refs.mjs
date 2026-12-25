// Every res:// path written in a scene, script or setting must name a file that exists with the same
// capital letters: a computer that ignores them hides the fault until the game is exported.
import fs from 'node:fs';
import path from 'node:path';

const QUOTED = /(["'])\*?res:\/\/((?:(?!\1)[^\n])*)\1/g;

/** [{ target, line, built }] for one file's text. `built`: completed while the game runs. */
export function references(text, isScript) {
  const found = [];
  text.split('\n').forEach((line, i) => {
    if (isScript && /^\s*(?:#|\/\/)/.test(line)) return;
    for (const m of line.matchAll(QUOTED)) {
      const target = m[2].split('::')[0];
      const after = line.slice(m.index + m[0].length);
      const built = /[%{}]/.test(target) || /^\s*(?:\+|%|\.path_join|\.format)/.test(after);
      if (target) found.push({ target, line: i + 1, built });
    }
  });
  return found;
}

/** 'ok', 'missing', or the way the path is really written. */
export function resolveExact(root, target, listed = new Map()) {
  let dir = root;
  const real = [];
  let exact = true;
  for (const part of target.split('/').filter(Boolean)) {
    if (!listed.has(dir)) {
      let names = [];
      try { names = fs.readdirSync(dir); } catch { /* not a folder */ }
      listed.set(dir, names);
    }
    const names = listed.get(dir);
    const name = names.includes(part) ? part : names.find((n) => n.toLowerCase() === part.toLowerCase());
    if (name === undefined) return 'missing';
    exact &&= name === part;
    real.push(name);
    dir = path.join(dir, name);
  }
  return exact ? 'ok' : real.join('/');
}
