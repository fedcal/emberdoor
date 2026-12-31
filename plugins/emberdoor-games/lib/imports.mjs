// Files that Godot could not import. It says so once: from the second run on it prints nothing and ends with 0
// (measured on Godot 4.8, 2026-12-31). What stays is `valid=false` in the .import file beside the source.
import fs from 'node:fs';
import path from 'node:path';
import { entriesOf } from './folder.mjs';

const FAILED = /^valid=false\s*$/m;

/**
 * `res://` paths of the sources whose last import failed. Left out is what the engine's own scan leaves out (`scan` and
 * `_should_skip_directory` in editor_file_system.cpp, 4.8): hidden names, a folder with .gdignore, another project inside.
 */
export function failedImports(root) {
  const walk = (dir, above) => {
    const entries = entriesOf(dir, above);
    if (dir !== root && entries.some((e) => ['.gdignore', 'project.godot'].includes(e.name))) return [];
    return entries.filter((e) => !e.name.startsWith('.')).flatMap((e) => {
      const { full } = e;
      if (e.isDirectory) return walk(full, e.above);
      if (!e.isFile || !e.name.endsWith('.import')) return [];
      const source = full.slice(0, -'.import'.length);
      return fs.existsSync(source) && FAILED.test(fs.readFileSync(full, 'utf8')) ? [`res://${path.relative(root, source).split(path.sep).join('/')}`] : [];
    });
  };
  return walk(root).sort();
}

/** The line the engine printed the first time, for each failed source that `output` does not name. */
export const silentFailures = (root, output) => failedImports(root).filter((f) => !output.includes(`'${f}'`))
  .map((f) => `ERROR: Error importing '${f}'. It failed in an earlier run, and the engine does not repeat it`);
