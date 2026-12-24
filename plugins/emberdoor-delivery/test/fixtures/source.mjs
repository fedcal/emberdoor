/** The files this plugin ships, for the tests that read the source instead of running it. */
import fs from 'node:fs';
import path from 'node:path';
import { PLUGIN } from './project.mjs';

/** Every shipped file as { rel, text }, `rel` with forward slashes. Tests are not shipped code. */
export function shipped(filter = () => true) {
  return fs.readdirSync(PLUGIN, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name))
    .map((file) => ({ rel: path.relative(PLUGIN, file).split(path.sep).join('/'), file }))
    .filter(({ rel }) => !rel.startsWith('test/') && filter(rel))
    .map(({ rel, file }) => ({ rel, text: fs.readFileSync(file, 'utf8') }));
}
export const code = () => shipped((rel) => rel.endsWith('.mjs'));

/** The specifiers a module imports, static and dynamic. */
export const importsOf = (text) => [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"]+)\1/g)].map((m) => m[2]);
