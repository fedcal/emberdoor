/**
 * The files of a project, for the checks of the stack packs. Node standard library only.
 *
 *   sources(dir, wanted)   { files: [{ rel, text }], problems: [reason] }. wanted(name) picks by file name.
 *
 * A link is never followed. What cannot be read, or is past a limit, is a problem and not a silence.
 */

import fs from 'node:fs';
import path from 'node:path';

const SKIPPED = new Set(['.git', 'node_modules', '.next', 'dist', 'build', 'out', 'bin', 'obj', 'vendor', '.venv', 'venv', '__pycache__', '.tox', 'site-packages', 'coverage']);
const MAX_FILES = 5000;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_DEPTH = 25;

export function sources(dir, wanted) {
  const files = [];
  const problems = [];
  const walk = (folder, depth) => {
    const rel = path.relative(dir, folder).split(path.sep).join('/');
    let entries;
    try { entries = fs.readdirSync(folder, { withFileTypes: true }); } catch (e) { problems.push(`${rel || '.'} cannot be read (${e.code})`); return; }
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = path.join(folder, entry.name);
      const name = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        // `target` is Maven's build folder where a pom.xml stands beside it, and a name like any other elsewhere.
        if (SKIPPED.has(entry.name) || (entry.name === 'target' && entries.some((e) => e.name === 'pom.xml'))) continue;
        if (depth === MAX_DEPTH) problems.push(`${name} is deeper than ${MAX_DEPTH} folders and was not read`);
        else walk(full, depth + 1);
        continue;
      }
      if (!entry.isFile() || !wanted(entry.name, name)) continue;
      if (files.length === MAX_FILES) { problems.push(`more than ${MAX_FILES} files: not all were read`); return; }
      try {
        if (fs.statSync(full).size > MAX_BYTES) problems.push(`${name} is larger than 2 MB and was not read`);
        else files.push({ rel: name, text: fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, '') });
      } catch (e) { problems.push(`${name} cannot be read (${e.code})`); }
    }
  };
  walk(dir, 0);
  return { files, problems: [...new Set(problems)] };
}

/** The workflow files of the repository that holds `dir`, the top found by its .git. */
export function workflows(dir) {
  let top = dir;
  while (!fs.existsSync(path.join(top, '.git')) && path.dirname(top) !== top) top = path.dirname(top);
  const root = fs.existsSync(path.join(top, '.git')) ? top : dir;
  const folder = path.join(root, '.github', 'workflows');
  if (!fs.existsSync(folder)) return { files: [], problems: [] };
  const read = sources(folder, (name) => /\.ya?ml$/.test(name));
  return { ...read, files: read.files.map((f) => ({ ...f, rel: path.relative(dir, path.join(folder, f.rel)).split(path.sep).join('/') })) };
}
