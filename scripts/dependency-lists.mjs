#!/usr/bin/env node
/**
 * The packages that build the site and the desktop app, as two CycloneDX lists in docs/records/dependencies/ (flow F08).
 *   node scripts/dependency-lists.mjs [--check] [--root <folder>]
 * Run it after each change of a lock file; then somebody looks at the licences again (docs/maintainers/dependency-overrides.md).
 * Exit 0 written or up to date, 1 --check found a list out of date, 2 a lock file cannot be read. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { listOfLock } from './lib/lock-parts.mjs';

const FOLDERS = ['site', 'desktop'];

/** One package on each line, so that a change of the lock file reads as a change of a few lines. */
function print(list) {
  const rows = (all) => `[\n${all.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]`;
  const { components, dependencies, ...head } = list;
  return `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "components": ${rows(components)},\n  "dependencies": ${rows(dependencies)}\n}\n`;
}

function main() {
  const { values: v } = parseArgs({ options: { check: { type: 'boolean' }, root: { type: 'string' } } });
  const root = path.resolve(v.root ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const lists = FOLDERS.map((name) => {
    const lock = path.join(root, name, 'package-lock.json');
    try { return { file: `docs/records/dependencies/${name}.cdx.json`, text: print(listOfLock(fs.readFileSync(lock, 'utf8'))) }; } catch (e) { throw new Error(`${name}/package-lock.json: ${e.code ?? e.message}`); }
  });
  const kept = (file) => { try { return fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
  const old = lists.filter((l) => kept(l.file) !== l.text);
  if (v.check) {
    old.forEach((l) => console.error(`${l.file} is out of date: run node scripts/dependency-lists.mjs, and look at the licences of what changed`));
    process.exitCode = old.length ? 1 : 0;
    return;
  }
  for (const l of old) { fs.mkdirSync(path.dirname(path.join(root, l.file)), { recursive: true }); fs.writeFileSync(path.join(root, l.file), l.text); }
  console.log(old.length ? `written: ${old.map((l) => l.file).join(', ')}` : 'both lists are up to date');
}

try { main(); } catch (e) { console.error(e.message); process.exitCode = 2; }
