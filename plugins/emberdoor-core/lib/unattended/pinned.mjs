/**
 * The files a run sheet names, fixed by their content (ROADMAP M136): the person accepts the sheet AND these.
 *
 *   pin(root, sheet)            { files: [{ path, sha256 }], problems }
 *   digestOf(sheet, files)      one text for the sheet and all of them
 *   isInside(file, folder)      is this path of the project in that folder, or that file?
 *
 * WHICH: every file or folder in `programs`; every one that a word of a command names; the folder before a pattern
 * (`test/*.mjs`); the file a runner reads its commands from (package.json, Makefile); a skill of the project.
 * WHICH NOT: what those files load in turn from elsewhere, an installed package, the program itself (`node`), a skill
 * of a plugin, and `inputs`, which are what the run reads and are expected to change. The page says so.
 */
import fs from 'node:fs';
import path from 'node:path';
import { startedCommands } from '../heredoc-data.mjs';
import { classifyShell } from './classify.mjs';
import { canonical, sha256 } from './values.mjs';

const MAX_FILES = 5000;
const MAX_BYTES = 100 * 1024 * 1024;
const RUNNERS = { npm: ['package.json'], pnpm: ['package.json'], yarn: ['package.json'], bun: ['package.json'], make: ['Makefile', 'makefile', 'GNUmakefile'], gmake: ['Makefile', 'makefile', 'GNUmakefile'], just: ['justfile', 'Justfile'] };
const SCRIPT = /\.(?:[cm]?[jt]sx?|py|sh|bash|zsh|rb|pl|php|ps1|cmd|bat|lua)$/i;

const posix = (p) => p.split(path.sep).join('/');
const plain = (p) => path.posix.normalize(p.replaceAll('\\', '/')).replace(/\/$/, '');
export const isInside = (file, folder) => file === plain(folder) || file.startsWith(`${plain(folder)}/`);
export const digestOf = (sheet, files) => sha256(canonical({ sheet, files }));

const stat = (full) => { try { return fs.lstatSync(full); } catch { return null; } };

function named(root, command, problems) {
  const started = startedCommands(command);
  if (!started || started.some(({ words }) => !words[0] || words.some((w) => /[$`]/.test(w)))) {
    problems.push(`commands: ${JSON.stringify(command.slice(0, 80))} cannot be followed to the files it runs. Put it in a script and name the script`);
    return [];
  }
  return started.flatMap(({ words }) => {
    const runner = RUNNERS[path.basename(String(words[0] ?? ''))]?.filter((f) => stat(path.join(root, f))) ?? [];
    return [...runner, ...words.flatMap((w) => [w, w.slice(w.indexOf('=') + 1)]).flatMap((w) => {
      const before = /[*?[{]/.test(w) ? w.slice(0, w.search(/[*?[{]/)).replace(/[^\\/]*$/, '') : w;
      const rel = posix(path.relative(root, path.resolve(root, before || '.')));
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return [];
      if (stat(path.join(root, rel))) return [rel];
      if (SCRIPT.test(w) && !w.startsWith('-')) problems.push(`commands: ${w} is not there, so what it will be cannot be accepted`);
      return [];
    })];
  });
}

export function pin(root, sheet) {
  const problems = [];
  const commands = sheet.commands ?? [];
  const wanted = [...(sheet.programs ?? []), ...commands.flatMap((c) => named(root, c, problems))];
  if (sheet.skill && !sheet.skill.includes(':') && /^[\w-]+$/.test(sheet.skill) && stat(path.join(root, '.claude', 'skills', sheet.skill))) wanted.push(`.claude/skills/${sheet.skill}`);
  if (!sheet.programs?.length && commands.some((c) => classifyShell(c).class === 'unknown')) problems.push('programs must list the files and folders that the commands run: they are fixed by their content when you accept the sheet');
  const files = new Map();
  let bytes = 0;
  const add = (rel) => {
    if (files.has(rel) || problems.length > 20) return;
    const full = path.join(root, rel);
    const s = stat(full);
    if (!s) { problems.push(`programs: ${rel} is not there`); return; }
    if (s.isSymbolicLink()) { problems.push(`${rel} is a link: name the file it leads to`); return; }
    if (s.isDirectory()) { for (const e of fs.readdirSync(full).sort()) if (e !== '.git') add(`${rel}/${e}`); return; }
    if (!s.isFile()) { problems.push(`${rel} is not a plain file`); return; }
    bytes += s.size;
    if (files.size >= MAX_FILES || bytes > MAX_BYTES) { problems.push('programs: too many files to fix by their content. Name a smaller folder'); throw new RangeError(); }
    try { files.set(rel, sha256(fs.readFileSync(full))); } catch { problems.push(`${rel} cannot be read`); }
  };
  try { for (const w of new Set(wanted.map(plain))) add(w); } catch (e) { if (!(e instanceof RangeError)) throw e; }
  return { files: [...files].map(([p, h]) => ({ path: p, sha256: h })).sort((a, b) => (a.path < b.path ? -1 : 1)), problems: [...new Set(problems)] };
}
