/**
 * A folder that lands on the records a person writes (ROADMAP M132, REQ-CONS-IND-012). `mv mine <state>/compliance`,
 * `cp -r`, `ln -s`, `rsync` and an unpacked archive name no protected file, and put one there all the same: the answers
 * of a person, a decision, the result of a simulation. Node standard library only.
 *
 *   placedFolders(seg, state)          the places a command puts folders in: [{ to, from, glob, cwd }]
 *   recordsAt(folder, placed, roots)   the record files that can be there afterwards, as absolute names
 *
 * What is in the folder is not looked at where it lands inside the state folder: the same command can fill it first, and
 * a link can be filled later. Where it lands above, only a record that is in it now counts; one that the same command
 * writes is judged as a write.
 */
import fs from 'node:fs';
import path from 'node:path';

import { step, stepDisk } from './judge-budget.mjs';
import { DEST_LAST, gitParts, globCouldBe, isOption, optionValues, toPosix } from './switchboard-write.mjs';
import { ALWAYS_ASKED, ALWAYS_PROTECTED } from './write-rules.mjs';

const GLOB = /[*?[]/;
const PWSH = new Set(['move-item', 'mi', 'move', 'copy-item', 'cpi', 'copy', 'rename-item', 'rni', 'ren']);
const LINKS = /^(?:symboliclink|junction|hardlink)$/i;
/** `cp` leaves a folder out without one of these. */
const RECURSIVE = /^(?:-[A-Za-z]*[rRa][A-Za-z]*|--recursive|--archive)$/;
const UNPACKS = { tar: ['-C', '--directory'], bsdtar: ['-C', '--directory'], unzip: ['-d'] };

const RECORDS = [...new Set([...ALWAYS_ASKED, ...ALWAYS_PROTECTED].map((g) => g.replace(/^\*\*\//, '').replace(/\*\*$/, 'record')))];
/** A record without the state folder and with fewer and fewer of its folders: `compliance/profile.json`, `profile.json`. */
const TAILS = [...new Set(RECORDS.flatMap((r) => r.split('/').slice(1).map((_, i, all) => all.slice(i).join('/'))))];

const isFile = (word, cwd) => {
  if (cwd === null || /[$~`]/.test(word)) return false;
  stepDisk();
  try { return fs.statSync(path.resolve(cwd || '.', word)).isFile(); } catch { return false; }
};

/** Where one source lands: under its own name in a folder that is there, or as the folder itself. */
function landings(source, dest, cwd, folders) {
  const src = toPosix(source);
  const name = path.posix.basename(src.replace(/\/+$/, ''));
  const glob = GLOB.test(name) ? name : null;
  if (!glob && (!folders || isFile(src, cwd))) return [];
  const from = glob ? path.posix.dirname(src) : src;
  const into = { to: dest, from, glob, cwd };
  return glob || /(?:^|\/)\.{0,2}$/.test(src) ? [into] : [into, { to: `${toPosix(dest).replace(/\/+$/, '')}/${name}`, from, glob, cwd }];
}

export function placedFolders({ name, args, operands }, state) {
  step(args.length);
  const { cwd } = state;
  if (UNPACKS[name]) {
    if (name === 'unzip' ? args.some((a) => /^-[A-Za-z]*[lptvZz]/.test(a)) : !args.some((a, i) => (i === 0 && /^[A-Za-z]*x[A-Za-z]*$/.test(a)) || /^(?:-[A-Za-z]*x[A-Za-z]*|--extract|--get)$/.test(a))) return [];
    const dirs = optionValues(args, UNPACKS[name]);
    return (dirs.length ? dirs : ['.']).map((to) => ({ to, from: null, glob: null, cwd }));
  }
  if (name === 'git') {
    const g = gitParts(args, state);
    if (g.sub === 'clone') return g.operands.slice(1).map((to) => ({ to, from: null, glob: null, cwd: g.cwd }));
    if (g.sub === 'worktree' && g.operands[0] === 'add') return g.operands.slice(1).map((to) => ({ to, from: null, glob: null, cwd: g.cwd }));
    return g.sub === 'mv' ? g.operands.slice(0, -1).flatMap((s) => landings(s, g.operands.at(-1), g.cwd, true)) : [];
  }
  if (PWSH.has(name) || (name === 'new-item' || name === 'ni') || name === 'mklink') {
    if (/^n/.test(name) && !args.some((a) => LINKS.test(a))) return [];
    // The parameters can stand in any order (-Destination, -Path), so every name counts as the place.
    step(operands.length);
    const [first] = operands;
    const other = operands.find((s) => s !== first);
    return operands.flatMap((to) => { const from = to === first ? other : first; return from === undefined ? [] : landings(from, to, cwd, true); });
  }
  if (!DEST_LAST.has(name) && name !== 'mv') return [];
  const dirs = optionValues(args, ['-t', '--target-directory']);
  const named = new Set(dirs);
  const dest = dirs.at(-1) ?? operands.at(-1);
  if (dest === undefined) return [];
  const sources = dirs.length ? operands.filter((o) => !named.has(o)) : operands.slice(0, -1);
  const folders = name === 'cp' ? args.some((a) => isOption(a) && RECURSIVE.test(a)) : name !== 'install';
  return sources.flatMap((s) => landings(s, dest, cwd, folders));
}

const holds = (p) => { stepDisk(); try { const s = fs.statSync(p); return s.isFile() || (s.isDirectory() && fs.readdirSync(p).length > 0); } catch { return false; } };

/** `folder`: the absolute place of `placed.to`; `sources`: the absolute places of `placed.from`; `roots`: the governing projects. */
export function recordsAt(folder, { glob }, sources, roots) {
  const inside = TAILS.filter((t) => !glob || globCouldBe(glob, t.split('/')[0])).map((t) => path.posix.join(folder, t));
  const above = roots.map((root) => path.posix.relative(folder, toPosix(root))).filter((rel) => !rel.startsWith('..') && !path.posix.isAbsolute(rel));
  const carried = above.flatMap((rel) => RECORDS.map((r) => path.posix.join(rel, r)))
    .filter((r) => (!glob || globCouldBe(glob, r.split('/')[0])) && sources.some((s) => holds(path.posix.join(s, r.replace(/\/record$/, '')))));
  return [...inside, ...carried.map((r) => path.posix.join(folder, r))];
}
