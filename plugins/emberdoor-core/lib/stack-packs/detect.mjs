/**
 * Which stacks a repository uses, and which pack answers for each (ROADMAP M104). Node standard library only.
 *
 *   knownStacks(file?)               data/known-stacks.json, read and checked. Throws with the reason.
 *   findStacks(root, { stacks, packs, plugins })   { found: [{ id, name, evidence[], pack }], notes: [] }.
 *   proposal(result, state?)         what `init` prints: the evidence, the pack, and how to use it.
 *
 * Which files mark a stack is said in data/stacks.json and asked through recognise.mjs; nothing here
 * holds a marker. A stack of that file that data/known-stacks.json does not name is known under its own name.
 *
 * `plugins` is [{ name, state }] for the plugins on this machine, with state "not enabled" (switched off)
 * or "not loaded" (enabled, and its version has no such pack or a broken one). `pack` is null when no
 * pack exists, or { plugin, id, state }: "ready", one of those two, or "not installed".
 * Detection reads files and changes none.
 */

import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { clean } from '../eol/files.mjs';
import { loadStacks } from '../stack-data.mjs';
import { NEW_STATE_DIR } from '../state-folders.mjs';
import { projectFiles } from './evidence.mjs';
import { detectProblem, recognise, stackFolders } from './recognise.mjs';

/** The command a person types. */
export const COMMAND = 'emberdoor';
export const KNOWN_STACKS = fileURLToPath(new URL('../../data/known-stacks.json', import.meta.url));
const ID = /^[a-z0-9][a-z0-9-]*$/;
const SHOWN = 3;

function stackProblem(s) {
  if (!ID.test(s?.id ?? '') || typeof s.name !== 'string' || !s.name) return 'a stack needs an id and a name';
  if (s.planned !== null && !/^M\d+$/.test(s.planned ?? '')) return `${s.id}: planned is a milestone or null`;
  if (s.pack && (!ID.test(s.pack.plugin ?? '') || !ID.test(s.pack.id ?? ''))) return `${s.id}: pack needs a plugin and an id`;
  if (s.detect === null) return s.pack ? `${s.id}: a stack with a pack must be recognised` : null;
  const wrong = detectProblem(s.detect);
  return wrong ? `${s.id}: ${wrong}` : null;
}

/** The stacks the marker data has and the list does not name, so that a new one there needs no change here. */
function unnamed({ stacks, buildTools = [] }) {
  const named = new Set([...buildTools, ...stacks.flatMap((s) => s.detect?.stacks ?? [])]);
  return loadStacks().stacks.filter((s) => !named.has(s.id)).map((s) => ({ id: s.id, name: s.name, planned: null, detect: { stacks: [s.id] } }));
}

export function knownStacks(file = KNOWN_STACKS) {
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`the list of known stacks cannot be read: ${e.message}`); }
  if (data?.kind !== 'known-stacks' || data.format !== 1 || !Array.isArray(data.stacks)) throw new Error('the list of known stacks is not in format 1');
  const problem = data.stacks.map(stackProblem).find(Boolean);
  if (problem) throw new Error(`the list of known stacks is wrong: ${problem}`);
  return [...data.stacks, ...unnamed(data)];
}

/** Packs of enabled plugins win over the known list, so a pack this list has never heard of is found too. */
function candidates(stacks, packs, plugins) {
  const stateOf = ({ plugin, id }) => {
    if (packs.some((p) => p.plugin === plugin && p.id === id)) return 'ready';
    return plugins.find((p) => p.name === plugin)?.state ?? 'not installed';
  };
  const known = stacks.map((s) => {
    const loaded = s.pack && packs.find((p) => p.plugin === s.pack.plugin && p.id === s.pack.id);
    return { id: s.id, name: s.name, detect: loaded ? loaded.stack.detect : s.detect, pack: s.pack ? { ...s.pack, state: stateOf(s.pack) } : null };
  });
  const others = packs.filter((p) => !stacks.some((s) => s.pack?.plugin === p.plugin && s.pack.id === p.id));
  // "No pack yet" would be wrong beside a pack for the same stack that the list has not heard of.
  const answered = new Set(others.filter((p) => !p.stack.detect.evidence).flatMap((p) => p.stack.detect.stacks));
  const open = known.filter((s) => s.detect && (s.pack || s.detect.evidence || !s.detect.stacks.every((id) => answered.has(id))));
  return [...open, ...others.map((p) => ({ id: p.id, name: p.header.name, detect: p.stack.detect, pack: { plugin: p.plugin, id: p.id, state: 'ready' } }))];
}

export function findStacks(root, { stacks = knownStacks(), packs = [], plugins = [] } = {}) {
  const all = candidates(stacks, packs, plugins);
  const { files, problems } = projectFiles(root);
  const folders = stackFolders(root, files);
  const answers = all.map((c) => ({ ...c, ...recognise(c.detect, root, files, folders) }));
  return {
    found: answers.filter((a) => a.found.length).map(({ id, name, pack, found }) => ({
      id, name, pack, evidence: found.map((e) => ({ ...e, dir: clean(e.dir, 200), file: clean(e.file, 200) })),
    })),
    notes: [...new Set([...problems, ...answers.flatMap((a) => a.unread)])],
  };
}

const listed = (evidence) => `${evidence.slice(0, SHOWN).map((e) => (e.why === 'the file is there' ? e.file : `${e.file} (${e.why})`)).join(', ')}${evidence.length > SHOWN ? ` and ${evidence.length - SHOWN} more` : ''}`;

export const settingFor = (ids) => `"stacks": ${JSON.stringify({ packs: ids })}`;

/** The directories to run a pack in when nothing at the top shows the stack; empty when something does. */
export function projectDirs(evidence) {
  const dirs = evidence.map((e) => e.dir);
  return dirs.includes('') ? [] : [...new Set(dirs)];
}

function packLines({ pack, evidence }) {
  if (!pack) return ['    no pack yet'];
  const head = `    pack ${pack.id}, in the plugin ${pack.plugin}`;
  if (pack.state === 'not loaded') return [`${head}, whose version here does not give it: update the plugin, then run ${COMMAND} stacks`];
  if (pack.state !== 'ready') return [`${head}, which is ${pack.state} here`];
  const [dir] = projectDirs(evidence);
  return [head, `      try it:  ${COMMAND} stacks check ${pack.id}${dir ? ` --at ${dir}` : ''}`];
}

/** `state` is the name of the project's state folder, which holds its configuration. */
export function proposal({ found, notes }, state = NEW_STATE_DIR) {
  if (!found.length) return ['Stacks: none that this tool knows was found here.', ...notes.map((n) => `  not read: ${n}`)];
  const ready = found.filter((f) => f.pack?.state === 'ready').map((f) => f.pack.id);
  return [
    'Stacks found here, and the files that show it:',
    ...found.flatMap((f) => [`  ${f.name}: ${listed(f.evidence)}`, ...packLines(f)]),
    ...notes.map((n) => `  not read: ${n}`),
    ...(ready.length ? [`To keep a pack for this project, add this to ${state}/config.json:  ${settingFor(ready)}`] : []),
    'Nothing was switched on.',
  ];
}
