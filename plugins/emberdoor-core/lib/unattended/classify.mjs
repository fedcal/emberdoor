/**
 * What kind of action a tool call is, for a run with nobody present (ROADMAP M136).
 *
 *   classifyCall({ tool, input, root, overrides })   { class, why }
 *
 * class: local | unknown | outward | irreversible | paid. The most severe part of a command decides.
 * A connector is classified by its name (lib/outward-tools.mjs), as the connector gate does, and is
 * `paid` when a word of its operation is about money. A shell command is read by the kernel's own
 * reader of started commands; what that reader cannot follow is unknown, never local.
 *
 * classifyShell(command, { pwsh, away })   the same for a shell command. With `away`, what only touches this computer
 *                                          (`"here": true` in the data) is `unknown`: for a question to a person who may be there.
 *
 * It judges what is written in the call, not what a program does once it runs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { startedCommands } from '../heredoc-data.mjs';
import { classifyTool, loadOutwardTools, operationWords } from '../outward-tools.mjs';
import { realInside } from '../safe-write.mjs';
import { fileURLToPath } from 'node:url';

const data = (name) => fileURLToPath(new URL(`../../data/${name}`, import.meta.url));
let loaded;
export function loadActions() {
  if (!loaded) {
    const doc = JSON.parse(fs.readFileSync(data('unattended-actions.json'), 'utf8'));
    const shell = doc.shell.map((r) => ({ class: r.class, here: r.here === true, re: new RegExp(r.is, 'i') }));
    loaded = { ...doc, shell, away: { ...doc, shell: shell.map((r) => (r.here ? { ...r, class: 'unknown' } : r)) } };
  }
  return loaded;
}

const SEVERITY = ['local', 'unknown', 'outward', 'irreversible', 'paid'];
export const HELD_CLASSES = Object.freeze(['outward', 'irreversible', 'paid']);
const worst = (list) => list.reduce((a, b) => (SEVERITY.indexOf(b.class) > SEVERITY.indexOf(a.class) ? b : a));

function oneCommand(words, toFile, t) {
  const typed = String(words[0] ?? '');
  const program = path.basename(typed.replaceAll('\\', '/')).replace(/\.(exe|cmd|bat|ps1)$/i, '');
  const text = [program, ...words.slice(1)].join(' ');
  if (!program || t.wrappers.includes(program.toLowerCase())) return hidden(text, t);
  // The local forms name their sub-command first, so a word like "push" in a commit message is not a push.
  const rule = t.shell.find((r) => r.class === 'local' && r.re.test(text)) ?? t.shell.find((r) => r.re.test(text));
  if (!rule) return { class: 'unknown', why: `nothing says what \`${program}\` does` };
  // `./test` is a file of somebody, not the program of that name.
  if (rule.class === 'local' && /[\\/]/.test(typed)) return { class: 'unknown', why: `\`${typed}\` is a file, and its name does not say what it does` };
  if (rule.class === 'local' && toFile) return { class: 'unknown', why: 'it writes a file through the shell' };
  return { class: rule.class, why: `\`${program}\` is ${rule.class} as it is written here` };
}

/** A command inside another, or one that cannot be read: any word of it may be the program. */
function hidden(text, t) {
  const words = text.split(/[\s;&|()'"`]+/).filter(Boolean).slice(0, 400);
  const found = words.map((_, i) => words.slice(i, i + 12).join(' '))
    .flatMap((part) => t.shell.filter((r) => HELD_CLASSES.includes(r.class) && r.re.test(part))).map((r) => ({ class: r.class, why: `it names a program that is ${r.class}, inside a command that cannot be followed` }));
  return found.length ? worst(found) : { class: 'unknown', why: 'the command cannot be followed to the program it starts' };
}

/** A name that bash opens as a connection. */
const SOCKET = /\/dev\/(?:tcp|udp)\//;

export function classifyShell(command, { pwsh = false, away = false } = {}) {
  const t = away ? loadActions().away : loadActions();
  if (typeof command !== 'string' || !command.trim()) return { class: 'unknown', why: 'it holds no command' };
  if (SOCKET.test(command)) return { class: 'outward', why: 'it opens a connection through a file name' };
  const commands = pwsh ? null : startedCommands(command);
  if (!commands?.length) return hidden(command, t);
  return worst(commands.map((c) => oneCommand(c.words, c.toFile, t)));
}

const isIn = (file, dir) => file === dir || file.startsWith(`${dir}/`);
const plainPath = (p) => path.posix.normalize(String(p).replaceAll('\\', '/')).replace(/\/$/, '');

/** A run writes documents, in the folders of its sheet. A program or an instruction it wrote would be run by a later one. */
function classifyWrite(file, root, writes) {
  if (typeof file !== 'string' || !file) return { class: 'unknown', why: 'it names no file' };
  const full = path.resolve(root, file);
  // A new file has no real path yet: the nearest folder that exists decides, so a link to another place is seen.
  let there = full;
  while (!fs.existsSync(there) && path.dirname(there) !== there) there = path.dirname(there);
  const rel = path.relative(root, full).split(path.sep).join('/');
  const real = realInside(root, there);
  if (rel.startsWith('../') || path.isAbsolute(rel) || !real) return { class: 'unknown', why: 'the file is outside the project' };
  if (path.relative(fs.realpathSync(root), fs.realpathSync(there)) !== path.relative(root, there)) return { class: 'unknown', why: 'a link leads to another place' };
  if (!writes.some((w) => isIn(rel, plainPath(w))) || rel.split('/').some((p) => p.startsWith('.'))) return { class: 'unknown', why: 'the sheet does not name that place under writes' };
  if (!DOCUMENT.test(rel) || INSTRUCTIONS.test(rel)) return { class: 'unknown', why: 'a run with nobody present writes documents: not a program, a configuration or instructions that a later session follows' };
  return { class: 'local', why: 'a document of the project' };
}
const DOCUMENT = /\.(?:md|markdown|txt|csv|tsv)$/i;
const INSTRUCTIONS = /(?:^|\/)(?:claude(?:\.local)?|agents|gemini|skill)\.md$|(?:^|\/)(?:requirements[^/]*|constraints|cmakelists)\.txt$/i;

export function classifyCall({ tool, input = {}, root, overrides = [], writes = [] }) {
  const t = loadActions();
  if (tool.startsWith('mcp__')) {
    const { table = null } = loadOutwardTools(data('outward-tools.json'));
    const v = classifyTool(tool, table, overrides);
    if (!v.gated) return { class: 'local', why: `the operation is classified ${v.class}` };
    const paid = operationWords(v.operation).some((w) => t.paidWords.includes(w));
    return { class: paid ? 'paid' : v.class, why: `the operation is classified ${v.class}${paid ? ' and its name is about money' : ''}` };
  }
  if (t.shellTools.includes(tool)) return classifyShell(input.command, { pwsh: tool === 'PowerShell' });
  if (Object.hasOwn(t.writeTools, tool)) return classifyWrite(input[t.writeTools[tool]], root, writes);
  if (t.localTools.includes(tool)) return { class: 'local', why: 'a tool that acts in the session' };
  return { class: 'outward', why: 'no list names this tool, and what is not known is taken as outward' };
}
