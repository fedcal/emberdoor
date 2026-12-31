/**
 * Rule packs (ROADMAP M98, REQ-ECCA-006): a rules file with a name and a version, whose rules `emberdoor rules install`
 * adds to the rules a person keeps for every project, or to the project's own with `--project`.
 *
 * An install only adds, and a rule can only stop a call or add a note to it, so no install lets through what was stopped
 * before. For the same reason there is no command that removes a pack or replaces one of its rules: no program can tell
 * a person from a program that drives it (lib/profile-guard.mjs), so that edit is made by a person, in the file.
 *
 * Two packs that speak about the same file are refused, with both names: nobody wrote them to be read together, and of
 * two messages about one file the agent is told only the first. A person who wants both keeps one as rules of their own.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { globalRulesFile } from './config-layers.mjs';
import { foldName } from './fold-name.mjs';
import { safeWrite } from './safe-write.mjs';
import { hasState, stateBase } from './state-folders.mjs';
import { RULES_FILE, patternClock, readRulesFile, rulesProblems } from './user-rules.mjs';

/* --------------------------------------------------------- do two globs meet? */

/** A glob as steps: `loop` can take any number of characters, `eats` one, `folders` any number of whole folders. */
function stepsOf(glob) {
  const out = [];
  for (let i = 0; i < glob.length;) {
    if (glob.startsWith('**/', i)) { out.push({ folders: true }); i += 3; } else if (glob.startsWith('**', i)) { out.push({ loop: 'any' }); i += 2; } else {
      out.push(glob[i] === '*' ? { loop: 'name' } : { eats: glob[i] === '?' ? 'name' : glob[i] });
      i += 1;
    }
  }
  return out;
}

/** One character that both can take: `any`, `name` (all but a slash) or the character itself. */
const share = (a, b) => a === b || a === 'any' || b === 'any' || (a === 'name' && b !== '/') || (b === 'name' && a !== '/');

/** The moves from place `at`: `[what it takes, where it leads]`, and the places reached without taking anything. Folders are two places: between names, and inside one. */
function movesFrom(steps, at) {
  const step = steps[at >> 1];
  if (!step) return { take: [], free: [] };
  const next = ((at >> 1) + 1) * 2;
  if (step.folders) return { take: [['any', at | 1], ['/', next]], free: at & 1 ? [] : [next] };
  if (step.loop) return { take: [[step.loop, at]], free: [next] };
  return { take: [[step.eats, next]], free: [] };
}

function meet(one, other) {
  const [a, b] = [stepsOf(one), stepsOf(other)];
  const width = b.length * 2 + 2;
  const seen = new Uint8Array((a.length * 2 + 2) * width);
  const open = [];
  const go = (x, y) => { if (!seen[x * width + y]) { seen[x * width + y] = 1; open.push([x, y]); } };
  go(0, 0);
  while (open.length) {
    const [x, y] = open.pop();
    if (x === a.length * 2 && y === b.length * 2) return true;
    const [from, to] = [movesFrom(a, x), movesFrom(b, y)];
    for (const n of from.free) go(n, y);
    for (const n of to.free) go(x, n);
    for (const [c, nx] of from.take) for (const [d, ny] of to.take) if (share(c, d)) go(nx, ny);
  }
  return false;
}

const forms = (glob) => { const g = foldName(glob); return g.endsWith('/**') && g.length > 3 ? [g, g.slice(0, -3)] : [g]; };

/** Is there a name that both globs match, as the gate matches them? Upper and lower case count as one, whatever this disk does. */
export const globsMeet = (one, other) => forms(one).some((a) => forms(other).some((b) => meet(a, b)));

/**
 * Every two rules of different packs whose globs meet: `{ packs, rules, globs }`, one for each two rules. Null when the
 * clock ran out first: anyone writes these globs, and the longest a file can hold take 20 seconds to compare.
 */
export function packsThatMeet(rules, clock) {
  const named = rules.filter((r) => r.pack && r.paths);
  const out = [];
  for (const [i, a] of named.entries()) for (const b of named.slice(i + 1)) {
    if (a.pack === b.pack) continue;
    const globs = a.paths.flatMap((g) => b.paths.map((h) => [g, h])).find(([g, h]) => clock.left() <= 0 || globsMeet(g, h));
    if (clock.left() <= 0) return null;
    if (globs) out.push({ packs: [a.pack, b.pack], rules: [a.id, b.id], globs });
  }
  return out;
}

export const meetingText = ({ packs, rules, globs }) => `the packs "${packs[0]}" and "${packs[1]}" speak about the same files: rule "${rules[0]}" (${globs[0]}) and rule "${rules[1]}" (${globs[1]})`;

/* ------------------------------------------------------------- what was installed */

const ordered = (v) => (Array.isArray(v) ? v.map(ordered) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordered(v[k])])) : v);
const bare = ({ pack, ...rule }) => rule;
const textOf = (rule) => JSON.stringify(ordered(bare(rule)));
const hashOf = (rules) => crypto.createHash('sha256').update(rules.map(textOf).sort().join('\n')).digest('hex');

/** The packs whose rules in this file are no longer the ones that were installed. */
export const changedPacks = ({ packs = [], rules }) => packs.filter((p) => hashOf(rules.filter((r) => r.pack === p.name)) !== p.sha256).map((p) => p.name);

/* ------------------------------------------------------------------- install */

const COMPARE_MS = 5000;
const answer = (code, ...lines) => ({ code, lines });

/** What stops this pack before the place is looked at. */
function packProblem(read) {
  if (read.state !== 'ok') return answer(read.state === 'invalid' ? 1 : 2, ...(read.state === 'absent' ? [`could not read ${read.file}: there is no such file`] : read.problems.map((p) => `${read.file}: ${p}`)));
  if (!read.pack) return answer(1, `${read.file} has no "pack" with a name and a version, so it is a rules file and not a pack`);
  if (read.mode) return answer(1, `the pack "${read.pack.name}" switches the mode "${read.mode}" on; only the person or the project does that`);
  const accepted = read.rules.filter((r) => r.origin).map((r) => r.id);
  return accepted.length ? answer(1, `the pack "${read.pack.name}" says that somebody accepted ${accepted.join(', ')}; a person accepts a rule here, not in a pack`) : null;
}

/** Why these rules cannot stand beside the ones in force, as sentences, or null when there was no time to compare them. */
function clashes(name, rules, others) {
  const taken = new Map(others.map((r) => [r.id, r.pack]));
  const ids = rules.filter((r) => taken.has(r.id)).map((r) => `rule "${r.id}" of the pack "${name}" has the id of a rule ${taken.get(r.id) ? `of the pack "${taken.get(r.id)}"` : 'that is not from a pack'}`);
  const meetings = packsThatMeet([...others, ...rules.map((r) => ({ ...r, pack: name }))], patternClock(COMPARE_MS));
  return meetings && [...ids, ...meetings.filter((m) => m.packs.includes(name)).map(meetingText)];
}

/** Add the rules of the pack in `file` to the person's rules, or to the project's. `{ code, lines }`: 0 installed, 1 refused, 2 not measured. Nothing is written unless 0. */
export function installPack(file, { root, project = false }) {
  const pack = readRulesFile(file);
  const problem = packProblem(pack);
  if (problem) return problem;
  if (project && !hasState(root)) return answer(2, 'there is no Emberdoor project here; run emberdoor init first, or leave out --project');
  const own = globalRulesFile();
  const team = path.join(stateBase(root), RULES_FILE);
  const target = project ? team : own;
  const read = [team, own].map((f) => readRulesFile(f));
  const broken = read.filter((r) => r.state === 'unreadable' || r.state === 'invalid');
  if (broken.length) return answer(2, ...broken.map((r) => `${r.file} cannot be applied (${r.problems[0]}), so nothing was installed`));

  const { name, version } = pack.pack;
  const here = read.find((r) => r.file === target);
  const had = here.rules.filter((r) => r.pack === name);
  const fresh = new Set(pack.rules.map(textOf));
  const lost = had.filter((r) => !fresh.has(textOf(r))).map((r) => r.id);
  if (lost.length) return answer(1, `the pack "${name}" is in ${target}, and version ${version} drops or changes ${lost.join(', ')}. That can loosen a rule, so a person takes the old rules out of the file first`);
  const others = read.flatMap((r) => r.rules.filter((x) => !(r === here && x.pack === name)));
  const stops = clashes(name, pack.rules, others);
  if (!stops) return answer(2, `the globs of the packs could not be compared in ${COMPARE_MS / 1000} s, so nothing was installed`);
  if (stops.length) return answer(1, ...stops, 'Nothing was installed.');

  const rules = [...here.rules.filter((r) => r.pack !== name), ...pack.rules.map((r) => ({ ...r, pack: name }))];
  const packs = [...here.packs.filter((p) => p.name !== name), { name, version, sha256: hashOf(pack.rules) }];
  const data = { schema: 'rules.v1', ...(here.mode ? { mode: here.mode } : {}), packs, rules };
  const wrong = rulesProblems(data);
  if (wrong.length) return answer(1, ...wrong, 'Nothing was installed.');
  const text = `${JSON.stringify(data, null, 2)}\n`;
  const same = had.length === pack.rules.length && here.packs.some((p) => p.name === name && p.version === version);
  if (same) return answer(0, `${name} ${version} is already in ${target}`);
  try {
    if (!project) fs.mkdirSync(path.dirname(target), { recursive: true });
    safeWrite(project ? root : path.dirname(target), target, text);
  } catch (err) { return answer(2, `${target} could not be written (${err.message})`); }
  return answer(0, `${name} ${version}: ${pack.rules.length} rule(s) in ${target}`, project ? 'They hold for everybody who works in this project.' : 'They hold in every project of this person.');
}
