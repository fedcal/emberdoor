// Emberdoor: the list of files from the project's own inventory (`emberdoor inventory build`), and whether it is still true.
// Apache-2.0. Node >= 22, standard library only.
//
// The inventory belongs to the plugin emberdoor-core. This plugin works without it, so it reads the file and imports
// nothing: `{ format, complete, entries: [{ path, git: 'unchanged', id }] }`, where `id` is the id git gives a file.
import { lstatSync, readFileSync } from 'node:fs';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { STATE_DIRS } from '../../../lib/names.mjs';
import { runGitWhole } from '../../../lib/safe-git.mjs';

const FOLDERS = [...STATE_DIRS].reverse(); // the current name first
const MAX_BYTES = 256 * 1024 * 1024;
const LIMITS = { timeoutMs: 60_000, maxBuffer: 256 * 1024 * 1024 };
const inside = (p) => typeof p === 'string' && p !== '' && !path.isAbsolute(p) && !/^[A-Za-z]:|\\/.test(p) && !p.split('/').includes('..');

/** The inventory of the project at this root, or null. A link is not followed: a checkout may ship one. */
export function readInventory(root) {
  for (const folder of FOLDERS) {
    const rel = `${folder}/inventory/inventory.json`;
    try {
      const steps = [folder, `${folder}/inventory`, rel].map((p) => lstatSync(path.join(root, p)));
      if (steps.some((s) => s.isSymbolicLink()) || !steps[2].isFile() || steps[2].size > MAX_BYTES) continue;
      const data = JSON.parse(readFileSync(path.join(root, rel), 'utf8'));
      if (Number.isInteger(data?.format) && Array.isArray(data.entries) && data.entries.length && data.entries.every((e) => inside(e?.path))) return { rel, complete: data.complete === true, entries: data.entries };
    } catch { /* no inventory here, or none that can be used: the caller lists the files itself */ }
  }
  return null;
}

/** Whether the file on the disk is still the blob `id`, with or without the line ends Git rewrites on checkout. */
export function holds(root, file, id) {
  let bytes;
  try {
    const full = path.join(root, file);
    bytes = fs.lstatSync(full).isSymbolicLink() ? Buffer.from(fs.readlinkSync(full)) : fs.readFileSync(full);
  } catch { return false; }
  const blob = (b) => createHash(id.length === 64 ? 'sha256' : 'sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
  return blob(bytes) === id || blob(Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1')) === id;
}

/** `{ changed, added, removed, unknown }` against what git has now, or null when git cannot say. */
export function compareInventory(root, inventory) {
  let ids; let dirty; let others;
  try {
    const git = (...args) => runGitWhole(root, args, LIMITS).output.toString('utf8');
    ids = new Map(git('ls-files', '-s', '-z').split('\0').filter(Boolean).map((l) => { const [meta, file] = l.split('\t'); return [file, meta.split(' ')[1]]; }));
    // The content is hashed here: `git diff` would run the filters that the project names.
    dirty = new Set([...ids].filter(([file, id]) => !holds(root, file, id)).map(([file]) => file));
    others = git('ls-files', '-z', '--others', '--exclude-standard').split('\0').filter(Boolean);
  } catch { return null; }
  const known = new Map(inventory.entries.map((e) => [e.path, e]));
  const now = [...new Set([...ids.keys(), ...others])];
  const present = new Set(now);
  return {
    changed: [...known.values()].filter((e) => e.id && ids.has(e.path) && (ids.get(e.path) !== e.id || dirty.has(e.path))).map((e) => e.path),
    added: now.filter((f) => !known.has(f)),
    removed: [...known.keys()].filter((f) => !present.has(f)),
    unknown: [...known.values()].filter((e) => !e.id && present.has(e.path)).length,
  };
}
