/**
 * Which projects decide about an active test at a folder, and where is the written permission?
 *
 *   governing(cwd, kernel)       { chain, root, folders, problem }; `chain` nearest first, `root` the outermost, which keeps the registers
 *   outsideLink(file, root)      true when a file of the project is really a link to one outside it
 *
 * Every ancestor with a state folder takes part, whether or not there is a .git: a folder planted below, with a .git of its own
 * or without one, is never the only one asked. The home folder and what is above it are left out when something nearer is
 * found, because a person may keep settings there that are about no project.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REGISTERS = /^(test-authorisations|security-tests)\./;
const above = (dir) => { const up = path.dirname(dir); return up === dir ? [dir] : [dir, ...above(up)]; };
/** A folder that cannot be opened may hold them: only one that is not there holds none. */
const holds = (base) => { try { return fs.readdirSync(path.join(base, 'registers')).some((f) => REGISTERS.test(f)); } catch (e) { return e.code !== 'ENOENT'; } };

export function governing(cwd, kernel, home = os.homedir()) {
  const all = above(path.resolve(cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd())).filter((dir) => kernel.stateBases(dir).length);
  const personal = new Set(above(path.resolve(home)));
  const near = all.filter((dir) => !personal.has(dir));
  const chain = near.length ? near : all;
  const root = chain.at(-1);
  const twice = root !== undefined && kernel.stateBases(root).filter(holds).length > 1;
  return { chain, root, folders: chain.flatMap((dir) => kernel.stateBases(dir)), problem: twice ? 'more than one folder of this project holds the registers of permissions, and they may not say the same (one that cannot be opened counts): keep one' : null };
}

export function outsideLink(file, root) {
  try {
    const from = path.relative(fs.realpathSync(root), fs.realpathSync(file));
    return from.startsWith('..') || path.isAbsolute(from);
  } catch { return false; }
}
