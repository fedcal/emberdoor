/** A script an agent configuration runs: what it does, and who can replace it. */
import fs from 'node:fs';
import path from 'node:path';
import { readBounded, inside, toPosix } from './safe-fs.mjs';
import { matchContent } from './content.mjs';
import { scanSecrets } from './secrets-scan.mjs';

export const isBinary = (buffer) => buffer.subarray(0, 8000).includes(0);

export function analyseScript(ctx, file, base, at) {
  const r = readBounded(file, base);
  if (r.status === 'absent') return ctx.cnm(at, 'the script does not exist');
  if (r.status === 'escapes') ctx.add('hook-script-outside-root', at, { key: at.path, detail: 'the script is a link that leaves the tree' });
  if (r.status !== 'ok') return ctx.cnm(at, r.reason);
  if (isBinary(r.buffer)) return ctx.add('opaque-executable', at, { key: at.path });
  const text = r.buffer.toString('utf8');
  matchContent(ctx, text, 'script', at);
  scanSecrets(ctx, text, at);
  return undefined;
}

/** POSIX write bits and ownership of the script and of each directory up to `base`. */
export function judgeWritability(ctx, file, base, at) {
  if (!ctx.rules.has('hook-script-writable')) return;
  if (ctx.platform === 'win32') {
    ctx.cnm(at, 'POSIX permission bits do not exist on this platform', 'hook-script-writable');
    return;
  }
  let current = file;
  for (let i = 0; i < 40; i += 1) {
    let st;
    try { st = fs.statSync(current); } catch (e) { ctx.cnm(at, `permissions cannot be read (${e.code})`, 'hook-script-writable'); return; }
    const sticky = st.isDirectory() && (st.mode & 0o1000);
    const foreign = ctx.uid !== null && st.uid !== ctx.uid && st.uid !== 0;
    if (((st.mode & 0o022) && !sticky) || (foreign && current === file)) {
      const what = current === file ? 'the script' : `the directory ${toPosix(path.relative(base, current)) || '.'}`;
      ctx.add('hook-script-writable', at, { key: what, detail: `${what} ${foreign ? 'belongs to another account' : 'is writable by group or others'}` });
      return;
    }
    const parent = path.dirname(current);
    if (current === base || parent === current || !inside(base, parent)) return;
    current = parent;
  }
}
