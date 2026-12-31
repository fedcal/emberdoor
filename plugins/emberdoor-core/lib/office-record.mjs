/**
 * The record of emberdoor-office, for `emberdoor uninstall` (ROADMAP M66). The plugin writes it in its own data
 * folder, outside every project, so it is not in the install record. Only the three files it is known to write
 * are named, only as plain files, and only in folders Claude Code made for that plugin.
 */
import fs from 'node:fs';
import path from 'node:path';

import { pluginsHome } from './marketplace.mjs';

const FOLDER = /^emberdoor-office(?:-[A-Za-z0-9._-]+)?$/;
const FILES = ['events.1.jsonl', 'events.jsonl', 'events.lock'];

function isPlain(file, kind) {
  try {
    const stat = fs.lstatSync(file);
    return kind === 'folder' ? stat.isDirectory() : stat.isFile();
  } catch { return false; }
}

/** The files there are, as full paths. A link is not followed: what it leads to is not the plugin's. */
export function officeRecords({ env = process.env, home } = {}) {
  const data = path.join(pluginsHome(env, home), 'data');
  let names = [];
  try { names = fs.readdirSync(data); } catch (e) { if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e; }
  return names.filter((n) => FOLDER.test(n) && isPlain(path.join(data, n), 'folder'))
    .flatMap((n) => FILES.map((f) => path.join(data, n, f))).filter((f) => isPlain(f, 'file'));
}

/** Lists the record and, when `apply`, removes it. Returns how many things it could not look at or remove. */
export function removeOfficeRecords({ apply, out = console.log, ...where }) {
  let files;
  try { files = officeRecords(where); } catch (e) {
    out(`  not measured: the folder of the plugins' data could not be read (${e.code})`);
    return 1;
  }
  if (files.length === 0) return 0;
  out(`Record of the agent office, outside this project: it holds the sessions of every project (${apply ? 'removed now' : 'removed with --apply'})`);
  let kept = 0;
  for (const file of files) {
    out(`  remove ${file}`);
    if (!apply) continue;
    try { fs.rmSync(file); } catch (e) {
      if (e.code === 'ENOENT') continue;
      kept += 1;
      out(`  kept: it could not be removed (${e.code})`);
    }
  }
  out('  While emberdoor-office stays enabled, the next session writes a new one. To stop it: /plugin disable emberdoor-office');
  return kept;
}
