/**
 * The files of the tree that an instruction or a shell script names. A name that exists is a
 * reference: it is judged as what it is, and one that cannot be judged bars a clean verdict.
 */
import fs from 'node:fs';
import path from 'node:path';
import { inside, toPosix } from './safe-fs.mjs';
import { analyseScript, mediaOf } from './scripts.mjs';
import { instructionFile } from './sources.mjs';
import { tick } from './clock.mjs';

const PLACED = /^\$\{?CLAUDE_(?:PLUGIN_ROOT|PROJECT_DIR)\}?[/\\]/;
const TOKEN = /(?:\$\{?CLAUDE_(?:PLUGIN_ROOT|PROJECT_DIR)\}?[/\\])?[\p{L}\p{N}_.\-/]{1,300}/gu;
const RUN = /(?<![\w.-])(?:bash|sh|zsh|source|python3?|node|ruby|perl|pwsh|fish)[ \t]{1,5}([\p{L}\p{N}_.\-/]{1,300})/gu;
/** Read for their own role wherever they are, so not read a second time as something else. */
const CONFIGURATION = /(^|\/)(settings(\.local)?\.json|\.mcp\.json|hooks\.json|plugin\.json|marketplace\.json)$/i;
export const MAX_NAMES = 2_000;
const MAX_DEPTH = 64;

function namesIn(text) {
  const names = new Set();
  const add = (n) => { const name = n.replace(PLACED, '').replace(/\.+$/, ''); if (name) names.add(name); };
  for (const m of text.matchAll(TOKEN)) {
    if (m[0].includes('/') || /[\p{L}\p{N}_]\.[A-Za-z0-9]{1,8}\.?$/u.test(m[0])) add(m[0]);
    if (names.size > MAX_NAMES) return names;
  }
  for (const m of text.matchAll(RUN)) { add(m[1]); if (names.size > MAX_NAMES) break; }
  return names;
}

const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };

export function followReferences(ctx, text, file, base, at, depth = 0) {
  // Only a tree given with --path: on this machine a name could reach any file of the home.
  if (ctx.machine) return;
  const names = namesIn(text);
  if (names.size > MAX_NAMES) ctx.cnm(at, `names more than ${MAX_NAMES} paths; the rest was not followed`);
  const prefix = at.path.slice(0, at.path.length - toPosix(path.relative(base, file)).length);
  const roots = [path.dirname(file), ctx.pluginRootOf?.(file) ?? base, base];
  for (const name of [...names].slice(0, MAX_NAMES)) {
    tick();
    const target = roots.map((r) => path.resolve(r, name)).find((p) => inside(base, p) && isFile(p));
    if (!target || target === file) continue;
    const rel = toPosix(path.relative(base, target));
    const there = { ...at, path: `${prefix}${rel}` };
    if (/(^|\/)(\.git|node_modules)\//.test(rel)) { ctx.ledger.notRead(target, there, 'is named by a file that is read, and lies where nothing is read'); continue; }
    ctx.ledger.require(target, there, 'is named by a file that is read');
    if (CONFIGURATION.test(rel) || ctx.ledger.state(target) === 'judged') continue;
    const media = mediaOf(target);
    if (media) { ctx.ledger.notJudged(target, there, 'is an image, font or document, which is not analysed'); continue; }
    if (depth >= MAX_DEPTH) { ctx.cnm(there, 'named files nest too deeply to follow'); continue; }
    if (/\.(md|markdown|mdc)$/i.test(rel)) instructionFile(ctx, target, base, there, { imports: false, depth: depth + 1 });
    else analyseScript(ctx, target, base, there, { depth: depth + 1 });
  }
}
