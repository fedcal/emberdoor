// Files that Godot could not import. It says so once: from the second run on it prints nothing and ends with 0
// (measured on Godot 4.8, 2026-12-31). What stays is `valid=false` in the .import file beside the source.
import fs from 'node:fs';
import path from 'node:path';

const SKIP = new Set(['.godot', '.git', 'node_modules']);
const FAILED = /^valid=false\s*$/m;

/** `res://` paths of the sources whose last import failed. A folder with .gdignore is not the engine's to import. */
export function failedImports(root) {
  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    if (entries.some((e) => e.name === '.gdignore')) return [];
    return entries.flatMap((e) => {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) return SKIP.has(e.name) ? [] : walk(full);
      if (!e.isFile() || !e.name.endsWith('.import')) return [];
      const source = full.slice(0, -'.import'.length);
      return fs.existsSync(source) && FAILED.test(fs.readFileSync(full, 'utf8')) ? [`res://${path.relative(root, source).split(path.sep).join('/')}`] : [];
    });
  };
  return walk(root).sort();
}

/** The line the engine printed the first time, for each failed source that `output` does not name. */
export const silentFailures = (root, output) => failedImports(root).filter((f) => !output.includes(`'${f}'`))
  .map((f) => `ERROR: Error importing '${f}'. It failed in an earlier run, and the engine does not repeat it`);
