/**
 * A project's own rules, as data (ROADMAP M98): `.emberdoor/rules.json`, contract `rules.v1`.
 *
 * This module reads the file, refuses what it cannot apply, and answers whether one rule matches
 * one write or one command. It takes no decision and writes nothing: lib/user-rules-gate.mjs turns
 * the answers into a deny or a note inside the existing gates.
 *
 * Two properties hold by construction:
 *  - a rule only restricts. There is no `allow` action, and an unknown field is refused, so no
 *    rule can loosen a built-in gate;
 *  - a file that cannot be applied whole is not applied in part. One wrong rule makes the file
 *    invalid, with a sentence that says which rule and why, and the gate denies on it. A rule
 *    that is silently skipped looks exactly like a rule that is kept.
 *
 * The file is written by anyone, so what it can cost is bounded twice. Its size, its rules, its
 * globs and its patterns have limits, and a file above one counts as broken. And a wall clock
 * (`patternClock`) runs from before the first file is read until the last rule is compared, once for
 * a person's own rules and once for the repository's, together far inside the 15 s a hook has: past it, a comparison answers "ran out of time", never "no match".
 * A pattern runs in a V8 context that can interrupt it (`node:vm`); a glob is compared step by step,
 * in a time that is its own length by the length of the name.
 *
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { loadSchema, validate } from './emberdoor.mjs';
import { foldName } from './fold-name.mjs';
import { FOLD_CASE, realRelative } from './write-rules.mjs';

export { RULES_FILE, rulesFiles } from './rules-places.mjs';
export const RULES_SCHEMA = 'rules.v1';
export const MAX_RULES_BYTES = 128 * 1024;
/** Globs in one file, and their characters, all rules together. The schema bounds one glob, one pattern and the number of rules. */
export const MAX_GLOBS = 500;
export const MAX_GLOB_CHARS = 16 * 1024;
/** One pattern on one text. Measured on macOS only: 200 patterns on short texts took 37 ms in all. */
export const PATTERN_LIMIT_MS = 250;
/** One tool call: reading the rules files and comparing every rule. Once for the person's own, then once for the repository's. */
export const CALL_LIMIT_MS = 3000;
/** A problem is repeated to the agent, and can quote the file: this much of each is enough to find it. */
const MAX_PROBLEM_CHARS = 300;

const today = () => new Date().toISOString().slice(0, 10);
const cut = (text) => (text.length > MAX_PROBLEM_CHARS ? `${text.slice(0, MAX_PROBLEM_CHARS - 3)}...` : text);

/* ----------------------------------------------------------------- reading */

/** Which fields each kind needs, and which it can use beside the common ones. */
const KIND_FIELDS = Object.freeze({
  path: { needs: ['paths'], may: ['except'] },
  command: { needs: ['pattern'], may: ['ignoreCase', 'onTimeout'] },
  content: { needs: ['pattern'], may: ['paths', 'except', 'ignoreCase', 'onTimeout'] },
  mode: { needs: ['mode'], may: ['except'] },
});
const OWN_FIELDS = ['paths', 'except', 'pattern', 'ignoreCase', 'onTimeout', 'mode'];

/** Why a glob can never match a project path, or null. Such a glob is a rule that does nothing. */
export function globProblem(glob) {
  if (/^(?:~[^/]*|\$HOME|\$\{HOME\}|\$env:\w+|\$\{env:\w+\}|%\w+%)(?:\/|$)/i.test(glob)) return `"${glob}" is in a home folder, and a rule is about the files of the project; paths start at the project folder, for example "src/**"${/^~[^/]/.test(glob) ? `. For a folder of the project with that name write "**/${glob}"` : ''}`;
  if (glob.endsWith('/')) return `"${glob}" names a directory and matches no file in it; write "${glob}**"`;
  if (glob.startsWith('./') || glob.startsWith('/') || /^[A-Za-z]:/.test(glob)) return `"${glob}" is not relative to the project; paths start at the project folder, for example "src/**"`;
  if (glob.includes('\\')) return `"${glob}" uses a backslash; separate folders with "/"`;
  if (/[{}]/.test(glob)) return `"${glob}" uses braces, which are not expanded; write one glob for each form`;
  if (glob.startsWith('!')) return `"${glob}" starts with "!", which has no meaning here; use "except"`;
  if (glob.split('/').includes('..')) return `"${glob}" leaves the project folder`;
  if (/\/\.?\//.test(glob)) return `"${glob}" has a folder with no name; write "${glob.replace(/\/(?:\.?\/)+/g, '/')}"`;
  return null;
}

/** Sentences about one rule that the schema cannot express. */
function ruleProblems(rule) {
  const at = `rule "${rule.id}"`;
  const { needs, may } = KIND_FIELDS[rule.kind];
  const problems = [
    ...needs.filter((f) => !(f in rule)).map((f) => `${at}: kind "${rule.kind}" needs "${f}"`),
    ...OWN_FIELDS.filter((f) => f in rule && !needs.includes(f) && !may.includes(f))
      .map((f) => `${at}: "${f}" has no effect on kind "${rule.kind}"`),
    ...[...(rule.paths ?? []), ...(rule.except ?? [])].map(globProblem).filter(Boolean).map((p) => `${at}: ${p}`),
  ];
  if (rule.origin && !(rule.examples?.stops && rule.examples?.passes)) problems.push(`${at}: a rule that began as a correction needs "examples" with one that stops and one that passes`);
  if (typeof rule.pattern === 'string') {
    try { new RegExp(rule.pattern); } catch (err) { problems.push(`${at}: the pattern is not a valid regular expression (${err.message})`); }
  }
  return problems;
}

/** Every reason `data` cannot be applied, as sentences. Empty means it can. */
export function rulesProblems(data) {
  const { schema } = loadSchema(RULES_SCHEMA);
  const shape = validate(schema, data);
  if (shape.length) return shape;
  const seen = new Set();
  const twice = new Set();
  for (const { id } of data.rules) { if (seen.has(id)) twice.add(id); seen.add(id); }
  const globs = data.rules.flatMap((r) => [...(r.paths ?? []), ...(r.except ?? [])]);
  const chars = globs.reduce((n, g) => n + g.length, 0);
  const packs = (data.packs ?? []).map((p) => p.name);
  return [
    ...(data.pack && data.packs ? ['"pack" makes a file a pack, and "packs" lists what was installed in one; a file has one of the two'] : []),
    ...packs.filter((p, i) => packs.indexOf(p) !== i).map((p) => `the pack "${p}" is listed twice`),
    ...data.rules.filter((r) => r.pack && !packs.includes(r.pack)).map((r) => `rule "${r.id}" says it is from the pack "${r.pack}", which "packs" does not list`),
    ...(globs.length > MAX_GLOBS ? [`the rules hold ${globs.length} globs; a file can hold ${MAX_GLOBS}`] : []),
    ...(chars > MAX_GLOB_CHARS ? [`the globs hold ${chars} characters together; a file can hold ${MAX_GLOB_CHARS}`] : []),
    ...[...twice].map((id) => `rule "${id}" is written twice; an id names one rule`),
    ...data.rules.flatMap(ruleProblems),
  ];
}

/**
 * Read one rules file: `{ state, file, mode, rules, problems, pack, packs }`.
 *
 * `state` is `absent` (no file: no rules, and nothing is wrong), `ok`, `unreadable` (it is there and
 * could not be read as JSON) or `invalid` (it was read and cannot be applied). A link is not
 * followed: the file that decides what is blocked must be the one in the project.
 */
export function readRulesFile(file) {
  const result = (state, problems = [], data = null) => ({
    state, file, problems: problems.map(cut), mode: data?.mode ?? null, rules: data?.rules ?? [], pack: data?.pack ?? null, packs: data?.packs ?? [],
  });
  let text;
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile()) return result('unreadable', ['it is not a regular file']);
    if (stat.size > MAX_RULES_BYTES) return result('unreadable', [`it is larger than ${MAX_RULES_BYTES} bytes`]);
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return result('absent');
    return result('unreadable', [`it cannot be read (${err.code ?? err.name})`]);
  }
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (err) {
    return result('unreadable', [`it is not valid JSON (${err.message})`]);
  }
  const problems = rulesProblems(data);
  return problems.length ? result('invalid', problems) : result('ok', [], data);
}

/**
 * The rules in force in several files (`rulesFiles`): each file's own rules, with that file's own
 * mode and `home`. They add up, because a rule can only restrict.
 * `{ rules, broken }`: `broken` holds the files that are there and cannot be applied, and those the
 * clock left no time to look at: nothing shows that they hold no rule.
 */
export function rulesInForce(files, on = today(), clock = patternClock()) {
  const read = files.map((at) => ({ ...at, ...(clock.left() > 0 ? readRulesFile(at.file)
    : { state: 'unreadable', problems: ['there was no time left to read it'], mode: null, rules: [] }) }));
  return {
    broken: read.filter((r) => r.state === 'unreadable' || r.state === 'invalid'),
    rules: read.flatMap((r) => r.rules.filter((rule) => !expired(rule, on) && (rule.kind !== 'mode' || rule.mode === r.mode))
      .map((rule) => ({ ...rule, home: r.home, file: r.file, own: r.own }))),
  };
}

export const expired = (rule, on = today()) => typeof rule.expires === 'string' && rule.expires < on;

/* ---------------------------------------------------------------- matching */

/**
 * A wall clock that starts now. `left()` is the time that is left of `limit`, in WHOLE milliseconds: a pattern cannot be
 * given less than one, so with a part of one left nothing runs any more, and every reader of the clock must see 0.
 */
export function patternClock(limit = CALL_LIMIT_MS) {
  const started = performance.now();
  return { left: () => Math.max(0, Math.floor(limit - (performance.now() - started))) };
}

/** The answer about a text on which the engine stopped with an error: out of memory for the search, not out of time. */
export const GAVE_UP = 'gave-up';
let context = null;
const COUNT = new vm.Script('{ const re = new RegExp(source, flags); let n = 0; for (const m of text.matchAll(re)) n += 1; n; }');

/**
 * How often `rule.pattern` occurs in `text`, null when it ran out of time, or GAVE_UP when the engine stopped with an
 * error on this text. That error must not leave the gate, which would end without an answer.
 */
export function countMatches(rule, text, clock = patternClock()) {
  const timeout = Math.min(PATTERN_LIMIT_MS, clock.left());
  if (timeout < 1) return null;
  context ??= vm.createContext(Object.create(null));
  Object.assign(context, { source: rule.pattern, flags: rule.ignoreCase ? 'gim' : 'gm', text: String(text) });
  try {
    return COUNT.runInContext(context, { timeout });
  } catch (err) {
    return err.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT' ? null : GAVE_UP;
  } finally {
    context.text = '';
  }
}

/** The step at `i` of a glob, with the meaning globMatch (lib/write-rules.mjs) gives it. */
const stepAt = (glob, i) => ['**/', '**', '*', '?'].find((s) => glob.startsWith(s, i)) ?? glob[i];

// The places in `text` a glob can stand at after `step`, from the places `at` before it, or null
// when there is none: `**/` is any folders or none, `**` anything, `*` anything inside one name,
// `?` one character of a name. One pass over the text, whatever the step is.
function advance(at, text, step) {
  const next = new Uint8Array(at.length);
  let seen = 0; // a place before this one could be stood at
  let open = 0; // `*` can still be reading the name this place is in
  let any = 0;
  for (let p = 0; p < at.length; p += 1) {
    const here = at[p];
    const slash = p > 0 && text[p - 1] === '/';
    let on;
    if (step === '**/') on = here || (seen && slash);
    else if (step === '**') on = here || seen;
    else if (step === '*') { open = here || (open && !slash); on = open; }
    else on = p > 0 && at[p - 1] && (step === '?' ? !slash : text[p - 1] === step);
    seen = seen || here;
    if (on) { next[p] = 1; any = 1; }
  }
  return any ? next : null;
}

/** Does `glob` match `name`? True, false, or null when the clock ran out first. */
export function globMatches(glob, name, foldCase = FOLD_CASE, clock = null) {
  const steps = foldCase ? foldName(glob) : glob;
  const text = foldCase ? foldName(name) : name;
  let at = new Uint8Array(text.length + 1);
  at[0] = 1;
  for (let i = 0; i < steps.length;) {
    if (clock && clock.left() <= 0) return null;
    const step = stepAt(steps, i);
    at = advance(at, text, step);
    if (!at) return false;
    i += step.length;
  }
  return at[text.length] === 1;
}

/**
 * Does one of `globs` match one of `names`? `folder/**` also matches `folder` itself, so that
 * removing or moving the whole folder is a write to what it holds. Null when the clock ran out.
 */
export function matchesAny(globs, names, clock = null) {
  for (const glob of globs) {
    const forms = glob.endsWith('/**') && glob.length > 3 ? [glob, glob.slice(0, -3)] : [glob];
    for (const form of forms) for (const name of names) {
      const answer = globMatches(form, name, FOLD_CASE, clock);
      if (answer !== false) return answer;
    }
  }
  return false;
}

/**
 * Is a file one the rule speaks about? One of its names inside `paths` is enough (every file when
 * absent). `except` releases it only when EVERY name is inside: a link in an excepted folder can
 * lead to a file that is not. Null when the clock ran out.
 */
function covers(rule, names, clock) {
  const inside = !rule.paths || matchesAny(rule.paths, names, clock);
  if (!inside || inside === null || !rule.except) return inside;
  for (const name of names) {
    const released = matchesAny(rule.except, [name], clock);
    if (!released) return released === null ? null : true;
  }
  return false;
}

const HIT = 'hit';
const TIMEOUT = 'timeout';
const answerOf = (covered) => (covered === null ? TIMEOUT : covered ? HIT : null);

/**
 * The names a rule reads a file by, from the folder of the rule's own file: as it is written, and
 * where it lands through links. A landing outside the folder is `..`, which no glob but `**` names.
 */
export function namesFrom(home, target) {
  const written = path.relative(home, target).split(path.sep).join('/');
  const landing = realRelative(home, target);
  const inside = written !== '' && !written.startsWith('..') && !path.isAbsolute(written);
  // Written from outside and landing inside: the folder itself was reached under another name.
  return landing && !inside ? [landing] : [...new Set([written || '.', landing ?? '..'])];
}

/**
 * Does `rule` match one write? `names` holds every name of the target (namesFrom), empty when the
 * target could not be named; `added` is the text the call writes and `replaced` the text it takes
 * out, so a content rule counts what the call ADDS: an edit beside an old violation is not one
 * more. Answers `hit`, `timeout` or null.
 */
export function matchWrite(rule, { names, added = '', replaced = '' }, clock) {
  if (rule.kind === 'path') return names.length ? answerOf(covers(rule, names, clock)) : null;
  if (rule.kind === 'mode') return names.length ? answerOf(covers(rule, names, clock)) : HIT;
  if (rule.kind !== 'content') return null;
  const covered = names.length ? covers(rule, names, clock) : !rule.paths;
  if (!covered) return answerOf(covered);
  const now = countMatches(rule, added, clock);
  if (typeof now !== 'number') return now ?? TIMEOUT;
  if (now === 0) return null;
  const before = replaced ? countMatches(rule, replaced, clock) : 0;
  if (typeof before !== 'number') return before ?? TIMEOUT;
  return now > before ? HIT : null;
}

/** Does `rule` match a shell command, in any of its spellings? Answers `hit`, `timeout` or null. */
export function matchCommand(rule, spellings, clock) {
  if (rule.kind !== 'command') return null;
  const counts = [...new Set(spellings)].map((text) => countMatches(rule, text, clock));
  if (counts.some((n) => n > 0)) return HIT;
  return counts.includes(null) ? TIMEOUT : counts.includes(GAVE_UP) ? GAVE_UP : null;
}

/** What a rule does with an answer: `block`, `warn`, or `report` (say it could not be checked). */
export function outcomeOf(rule, answer) {
  if (answer === HIT) return rule.action;
  return (rule.onTimeout ?? (rule.action === 'block' ? 'block' : 'report'));
}

/* ---------------------------------------------------------------- examples */

/** Run a rule's own examples: the ones that do not behave as written, with what happened. */
export function exampleFailures(rule, clock = patternClock()) {
  const answer = (example) => {
    if (rule.kind === 'command') return matchCommand(rule, [example], clock);
    if (rule.kind === 'content') return matchWrite({ ...rule, paths: undefined, except: undefined }, { names: [], added: example }, clock);
    return matchWrite(rule, { names: [example] }, clock);
  };
  const run = (list, wanted) => (list ?? []).map((example) => ({ example, wanted, got: answer(example) }))
    .filter(({ got }) => got === TIMEOUT || got === GAVE_UP || (got === HIT) !== (wanted === 'stops'));
  return [...run(rule.examples?.stops, 'stops'), ...run(rule.examples?.passes, 'passes')];
}
