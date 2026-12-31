/**
 * The parsed facts of a large memory, so that a prompt, a search or a write does not read and parse
 * every file again (ROADMAP M102). A file counts as unchanged when its size, inode, modification and
 * change times are the ones recorded: the inode and the change time are given by this disk, so a cache
 * that comes with a cloned project is never used. The fact files stay the only source: without the
 * cache, or with a broken one, they are read.
 *
 * Under KEEP_FROM facts nothing is stored. From there on the parsed facts are kept in `scratch/`,
 * which git ignores. They are stored again when many files changed or when one was removed, and
 * dropped when the memory shrinks, so that a deleted fact does not stay in the cache.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readInside, realInside, safeWrite } from './safe-write.mjs';

export const KEEP_FROM = 200;
const STORE_AFTER = 20;
/** A file changed this recently may change again with the same times: it is read again next time. */
const SETTLED_MS = 50;
const VERSION = 1;

const known = new Map(); // facts folder -> Map(name -> { sig, fact }), for a process that lives on
const signature = (st) => `${st.size}:${st.ino}:${st.mtimeMs}:${st.ctimeMs}`;

/** A project's own .gitignore may lack the scratch folder: what is private there ignores itself. */
export function ignoreFolder(root, dir) {
  const ignore = path.join(dir, '.gitignore');
  if (!fs.existsSync(ignore)) safeWrite(root, ignore, '*\n');
}

function stored(root, file) {
  try {
    const c = JSON.parse(readInside(root, file) ?? 'null');
    return c?.version === VERSION && Array.isArray(c.facts) ? new Map(c.facts.map(([name, sig, fact]) => [name, { sig, fact }])) : new Map();
  } catch { return new Map(); }
}

function store(root, scratch, file, entries) {
  try {
    ignoreFolder(root, scratch);
    safeWrite(root, file, JSON.stringify({ version: VERSION, facts: [...entries].map(([name, e]) => [name, e.sig, e.fact]) }));
  } catch { /* a cache that cannot be stored costs time, nothing else */ }
}

function drop(root, file) {
  try { if (fs.existsSync(file) && realInside(root, file)) fs.rmSync(file); } catch { /* it is not read any more */ }
}

const copy = (fact) => ({ ...fact, ...(Array.isArray(fact.tags) ? { tags: [...fact.tags] } : {}) });

/** `[{ file, ...fact }]` for every `.md` file of `folder`. `parse(source)` makes the fact of one file. */
export function readFacts(root, { facts: folder, scratch }, parse) {
  if (!fs.existsSync(folder)) return [];
  const names = fs.readdirSync(folder).filter((n) => n.endsWith('.md'));
  const cached = names.length >= KEEP_FROM && realInside(root, folder) !== null;
  const file = path.join(scratch, 'facts-cache.json');
  const before = cached ? known.get(folder) ?? stored(root, file) : new Map();
  const after = new Map();
  const now = Date.now();
  let read = 0;
  const out = names.flatMap((name) => {
    const at = path.join(folder, name);
    const st = cached ? fs.lstatSync(at, { throwIfNoEntry: false }) : null;
    const sig = st?.isFile() ? signature(st) : null; // a link is read each time, by the reader that refuses one leading out
    const hit = sig === null ? undefined : before.get(name);
    if (hit?.sig === sig && sig !== null) { after.set(name, hit); return [{ file: at, ...copy(hit.fact) }]; }
    const source = readInside(root, at);
    if (source === null) return [];
    read += 1;
    const fact = parse(source);
    if (sig !== null && now - Math.max(st.mtimeMs, st.ctimeMs) > SETTLED_MS) after.set(name, { sig, fact });
    return [{ file: at, ...copy(fact) }];
  });
  if (cached) {
    known.set(folder, after);
    if (read >= STORE_AFTER || [...before.keys()].some((name) => !after.has(name))) store(root, scratch, file, after);
  } else {
    known.delete(folder);
    drop(root, file); // the memory shrank: what the cache still holds is not needed, and may be deleted text
  }
  return out;
}
