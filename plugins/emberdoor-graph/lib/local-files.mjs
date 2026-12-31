/**
 * What this plugin writes outside its own folder, each only from a command a person runs, after the change is shown
 * and a person said yes at a terminal: the section in CLAUDE.md, the paths of tools in the local settings, and the
 * merge driver in the git settings of this clone.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { askPerson } from './ask.mjs';
import { serialise } from './build.mjs';
import { LOCAL_FILE } from './layers.mjs';
import { clean } from './query.mjs';
import { readInside, safeWrite } from './safe-write.mjs';
import { CouldNotMeasure } from './scope.mjs';
import { hasState, stateBase, stateName } from './state-folders.mjs';
import { findProgram, programsOnPath } from '../scripts/win-spawn.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'graph.mjs');
/** The text of a file of the project, '' when there is none. A link that leaves the project is refused by the write. */
const textOf = (root, file) => { if (!fs.existsSync(file)) return ''; const t = readInside(root, file); if (t === null) throw new CouldNotMeasure(`${path.basename(file)} is not a plain file of this project`); return t; };

/** The lines that go and come, with the line number of the first. The change is one block, so one block is shown. */
export function difference(before, after) {
  const [a, b] = [before, after].map((t) => t.split('\n'));
  let start = 0;
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end += 1;
  return [`@@ line ${start + 1}`, ...a.slice(start, a.length - end).map((l) => `-${l}`), ...b.slice(start, b.length - end).map((l) => `+${l}`)];
}

/** Shows what each file becomes, asks once, and writes all of them or none. */
async function propose(root, changes, { out, seam }, question) {
  const real = changes.filter((c) => c.before !== c.after);
  if (!real.length) { out('nothing to change'); return false; }
  for (const c of real) { out(`${c.name}:`); difference(c.before, c.after).forEach((l) => out(l)); }
  const { yes, why } = await (seam.ask ?? askPerson)(question);
  if (!yes) throw new CouldNotMeasure(`nothing was written: ${why ?? 'the answer was no'}`);
  for (const c of real) if (c.file) { if (textOf(root, c.file) !== c.before) throw new CouldNotMeasure(`${c.name} changed meanwhile, and was not written`); safeWrite(root, c.file, c.after); }
  return true;
}

const [OPEN, CLOSE] = ['<!-- emberdoor-graph section start -->', '<!-- emberdoor-graph section end -->'];
const SECTION = `${OPEN}
## Project graph

Before you move, delete or change a file that others may import, run \`emberdoor graph impact <file> --live\`.
An empty answer is no proof that nothing uses the file: search the text too.
${CLOSE}`;

export async function instructions(root, args, { remove }, io) {
  const file = path.join(root, 'CLAUDE.md');
  const before = textOf(root, file);
  const [from, to] = [before.indexOf(OPEN), before.indexOf(CLOSE)];
  if ((from < 0) !== (to < 0) || to < from || before.indexOf(OPEN, from + 1) > from) throw new CouldNotMeasure('CLAUDE.md holds a broken pair of marks of this section; mend it by hand');
  const there = from >= 0;
  const without = there ? `${before.slice(0, from).replace(/\n+$/, '\n')}${before.slice(to + CLOSE.length).replace(/^\n/, '')}` : before;
  const after = remove ? without : there ? before.slice(0, from) + SECTION + before.slice(to + CLOSE.length) : `${before}${before && !before.endsWith('\n') ? '\n' : ''}${before ? '\n' : ''}${SECTION}\n`;
  if (await propose(root, [{ name: 'CLAUDE.md', file, before, after }], io, 'Write this to CLAUDE.md?')) io.out('wrote CLAUDE.md');
  return 0;
}

const KNOWN = ['git', 'psql', 'python3', 'whisper'];
/** `tools find`: which programs the outward commands could use are here, and their paths kept in the local settings. */
export async function find(root, args, options, io) {
  if (args[0] !== 'find' || args.length !== 1) throw new CouldNotMeasure('tools takes find, or install <name>');
  const env = io.seam.env ?? process.env;
  const found = KNOWN.map((name) => [name, programsOnPath(name, { env, cwd: root, avoid: root }).find((p) => p.trusted)?.file]);
  for (const [name, file] of found) io.out(`${name}: ${file ?? 'not found outside the project'}`);
  const have = Object.fromEntries(found.filter(([, f]) => f));
  if (!Object.keys(have).length) return 1;
  if (!hasState(root)) throw new CouldNotMeasure('this project has no state folder to keep the paths in; run `emberdoor init` first');
  const file = path.join(stateBase(root), LOCAL_FILE);
  const before = textOf(root, file);
  let now;
  try { now = before === '' ? {} : JSON.parse(before); } catch { throw new CouldNotMeasure(`${LOCAL_FILE} is not valid JSON; mend it first`); }
  const after = `${JSON.stringify({ ...now, graph: { ...now.graph, tools: { ...now.graph?.tools, ...have } } }, null, 2)}\n`;
  const ignore = path.join(root, '.gitignore');
  const rules = textOf(root, ignore);
  const line = `${stateName(root)}/${LOCAL_FILE}`;
  const ignored = !fs.existsSync(path.join(root, '.git')) || git(root, ['check-ignore', '-q', line]).status === 0;
  const changes = [...(ignored ? [] : [{ name: '.gitignore', file: ignore, before: rules, after: `${rules}${rules && !rules.endsWith('\n') ? '\n' : ''}${line}\n` }]), { name: line, file, before, after }];
  if (await propose(root, changes, io, 'Keep these paths in your local settings?')) io.out(`wrote ${line}. It is yours alone: keep it out of git`);
  return 0;
}

/* The merge driver ------------------------------------------------------------------------------ */

const ATTRIBUTE = (root) => `${stateName(root)}/graph/graph.json merge=emberdoor-graph`;
const git = (root, args) => spawnSync(findProgram('git', { cwd: root, avoid: root }), args, { cwd: root, encoding: 'utf8', windowsHide: true });

export async function mergeDriver(root, args, { remove }, io) {
  if (git(root, ['rev-parse', '--git-dir']).status !== 0) throw new CouldNotMeasure('this is not a git repository');
  const file = path.join(root, '.gitattributes');
  const before = textOf(root, file);
  const lines = before.split('\n').filter((l) => l !== ATTRIBUTE(root));
  const after = remove ? lines.join('\n') : before.split('\n').includes(ATTRIBUTE(root)) ? before : `${before}${before && !before.endsWith('\n') ? '\n' : ''}${ATTRIBUTE(root)}\n`;
  if (/["$`\\]/.test(SCRIPT) && process.platform !== 'win32') throw new CouldNotMeasure('the path of this plugin holds a character that a git setting would read as a command');
  const command = `node "${SCRIPT.replaceAll('\\', '/')}" merge-files %O %A %B`;
  const set = git(root, ['config', '--local', '--get', 'merge.emberdoor-graph.driver']).stdout.trim();
  const wanted = remove ? '' : command;
  if (!await propose(root, [{ name: 'the git settings of this clone (.git/config), merge.emberdoor-graph.driver', before: set, after: wanted }, { name: '.gitattributes', file, before, after }], io, 'Make these changes?')) return 0;
  const r = remove ? git(root, ['config', '--local', '--remove-section', 'merge.emberdoor-graph']) : git(root, ['config', '--local', 'merge.emberdoor-graph.driver', command]);
  if (r.status !== 0 && !(remove && !set)) throw new CouldNotMeasure('git did not take the setting');
  io.out(remove ? 'removed' : 'done. Each clone needs this command once: a repository cannot set it for others');
  return 0;
}

/** What git runs: keeps the entries both sides kept and those one side added, writes the result over `ours`. */
export function mergeFiles(root, files, options, { out }) {
  const [base, ours, theirs] = files.map((f) => { try { return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), f), 'utf8')); } catch { return null; } });
  if (![ours, theirs].every((g) => g?.schema === 'graph.v1' && Array.isArray(g.nodes) && Array.isArray(g.edges))) { out('one side is not a graph: git keeps the conflict'); return 1; }
  const merged = (key, name) => {
    const [b, o, t] = [base, ours, theirs].map((g) => new Map((g?.[name] ?? []).map((x) => [key(x), x])));
    return [...new Set([...o.keys(), ...t.keys()])].filter((k) => (o.has(k) && t.has(k)) || !b.has(k)).sort((x, y) => (x < y ? -1 : 1)).map((k) => {
      const [mine, other] = [o.get(k), t.get(k)];
      return !mine || (other && JSON.stringify(mine) === JSON.stringify(b.get(k))) ? other : mine;
    });
  };
  const nodes = merged((n) => n.id, 'nodes');
  const ids = new Set(nodes.map((n) => n.id));
  const edges = merged((e) => JSON.stringify([e.from, e.kind, e.to, e.evidence, e.extractor, e.group]), 'edges').filter((e) => ids.has(e.from) && ids.has(e.to));
  fs.writeFileSync(path.resolve(process.cwd(), files[1]), serialise({ ...ours, nodes, edges }));
  out(clean('the two graphs are joined, and the result answers nothing until you run: emberdoor graph build --full'));
  return 0;
}
