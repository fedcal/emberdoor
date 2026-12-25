#!/usr/bin/env node
/**
 * Leave a one-line file at every old path that a local install may have written into a project:
 * the hook scripts, the MCP server and the command. Node standard library only.
 *
 *   node stubs.mjs           [--root <dir>]   preview, writes nothing
 *   node stubs.mjs --write   [--root <dir>]   write the missing stubs
 *
 * Run it after rename.mjs --apply and commit the result on its own: while the old path exists git
 * does not follow the move, so stubs in the same commit would break the merge of open branches.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startedDirectly } from '../lib/entry.mjs';
import { loadMap, STUB_MARK } from './rename.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** [{ rel, text, mode }] for every script a local install can point at. */
export function stubs(root, map) {
  const out = [];
  for (const short of map.releasedPlugins) {
    const now = `${map.to}-${short}`;
    for (const dir of ['hooks', 'mcp', 'bin']) {
      const from = path.join(root, 'plugins', now, dir);
      if (!fs.existsSync(from)) continue;
      for (const file of fs.readdirSync(from).filter((f) => f.endsWith('.mjs')).sort()) {
        const old = file === `${map.to}.mjs` ? `${map.from}.mjs` : file;
        out.push({
          rel: `plugins/${map.from}-${short}/${dir}/${old}`,
          text: `${dir === 'bin' ? '#!/usr/bin/env node\n' : ''}${STUB_MARK} Projects set up before the rename still start this path.\nimport '../../${now}/${dir}/${file}';\n`,
          mode: dir === 'bin' ? 0o755 : 0o644,
        });
      }
    }
  }
  return out;
}

export function writeStubs(root, list) {
  const missing = list.filter((s) => !fs.existsSync(path.join(root, s.rel)));
  for (const s of missing) {
    fs.mkdirSync(path.dirname(path.join(root, s.rel)), { recursive: true });
    fs.writeFileSync(path.join(root, s.rel), s.text, { mode: s.mode });
  }
  return missing;
}

function main(argv) {
  const at = argv.indexOf('--root');
  const bad = argv.filter((a, i) => !(a === '--write' || a === '--root' || (at !== -1 && i === at + 1)));
  if (bad.length) { console.error(`unknown argument: ${bad.join(' ')}`); return 2; }
  const root = path.resolve(at === -1 ? path.join(HERE, '..', '..') : argv[at + 1]);
  const list = stubs(root, loadMap());
  if (!list.length) { console.error('no renamed plugin found: run rename.mjs --apply first'); return 2; }
  if (!argv.includes('--write')) {
    for (const s of list) console.log(s.rel);
    console.log(`preview: ${list.length} stubs; nothing was written. Use --write.`);
    return 0;
  }
  console.log(`wrote ${writeStubs(root, list).length} of ${list.length} stubs`);
  return 0;
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
