/**
 * A project's own rules, as data (ROADMAP M98): `.foundry/rules.json`, contract `rules.v1`.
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
 * A pattern is somebody's regular expression, and some take exponential time. Each runs in a V8
 * context under a wall-clock limit (`node:vm`, which interrupts a running expression), and all the
 * patterns of one call share a budget that stays far inside the 15 s hook timeout.
 *
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { loadSchema, validate } from './foundry.mjs';
import { globMatch, FOLD_CASE } from './write-rules.mjs';

export const RULES_FILE = 'rules.json';
export const RULES_SCHEMA = 'rules.v1';
/** Where the file is, as a person reads it in a message. */
export const RULES_PLACE = `.foundry/${RULES_FILE}`;
export const MAX_RULES_BYTES = 256 * 1024;
/** One pattern on one text. Measured on macOS only: 200 patterns on short texts took 37 ms in all. */
export const PATTERN_LIMIT_MS = 250;
/** Every pattern of one tool call together. */
export const CALL_LIMIT_MS = 3000;

const today = () => new Date().toISOString().slice(0, 10);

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
  if (glob.endsWith('/')) return `"${glob}" names a directory and matches no file in it; write "${glob}**"`;
  if (glob.startsWith('./') || glob.startsWith('/') || /^[A-Za-z]:/.test(glob)) return `"${glob}" is not relative to the project; paths start at the project folder, for example "src/**"`;
  if (glob.includes('\\')) return `"${glob}" uses a backslash; separate folders with "/"`;
  if (/[{}]/.test(glob)) return `"${glob}" uses braces, which are not expanded; write one glob for each form`;
  if (glob.startsWith('!')) return `"${glob}" starts with "!", which has no meaning here; use "except"`;
  if (glob.split('/').includes('..')) return `"${glob}" leaves the project folder`;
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
  return [
    ...[...twice].map((id) => `rule "${id}" is written twice; an id names one rule`),
    ...data.rules.flatMap(ruleProblems),
  ];
}

/**
 * Read one rules file: `{ state, file, mode, rules, problems }`.
 *
 * `state` is `absent` (no file: no rules, and nothing is wrong), `ok`, `unreadable` (it is there and
 * could not be read as JSON) or `invalid` (it was read and cannot be applied). A link is not
 * followed: the file that decides what is blocked must be the one in the project.
 */
export function readRulesFile(file) {
  const result = (state, problems = [], data = null) => ({
    state, file, problems, mode: data?.mode ?? null, rules: data?.rules ?? [],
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

/** The rules file of a project directory. */
export const rulesFileOf = (dir) => path.join(dir, '.foundry', RULES_FILE);

/**
 * The rules in force under several governing directories (`policyChain`): each file's own rules,
 * with that file's own mode. They add up, because a rule can only restrict.
 * `{ rules, broken }`: `broken` holds the files that are there and cannot be applied.
 *
 * `files` is the only thing that says where rules come from. The configuration layers and rule
 * packs supply more files here; nothing below depends on where a file was.
 */
export function rulesInForce(files, on = today()) {
  const read = files.map(readRulesFile);
  return {
    broken: read.filter((r) => r.state === 'unreadable' || r.state === 'invalid'),
    rules: read.flatMap((r) => r.rules.filter((rule) => !expired(rule, on) && (rule.kind !== 'mode' || rule.mode === r.mode))),
  };
}

export const expired = (rule, on = today()) => typeof rule.expires === 'string' && rule.expires < on;

/* ---------------------------------------------------------------- matching */

/** A clock for the patterns of one call. `spent()` is true once their shared budget is used up. */
export function patternClock(limit = CALL_LIMIT_MS) {
  let used = 0;
  return { add: (ms) => { used += ms; }, left: () => Math.max(0, limit - used) };
}

let context = null;
const COUNT = new vm.Script('{ const re = new RegExp(source, flags); let n = 0; for (const m of text.matchAll(re)) n += 1; n; }');

/** How often `rule.pattern` occurs in `text`, or null when it ran out of time. */
export function countMatches(rule, text, clock = patternClock()) {
  const timeout = Math.min(PATTERN_LIMIT_MS, Math.floor(clock.left()));
  if (timeout < 1) return null;
  context ??= vm.createContext(Object.create(null));
  Object.assign(context, { source: rule.pattern, flags: rule.ignoreCase ? 'gim' : 'gm', text: String(text) });
  const started = performance.now();
  try {
    return COUNT.runInContext(context, { timeout });
  } catch (err) {
    if (err?.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') return null;
    throw err;
  } finally {
    clock.add(performance.now() - started);
    context.text = '';
  }
}

/**
 * Does one of `globs` match one of `names`? `folder/**` also matches `folder` itself, so that
 * removing or moving the whole folder is a write to what it holds.
 */
export function matchesAny(globs, names) {
  return globs.some((g) => names.some((n) => globMatch(g, n, FOLD_CASE)
    || (g.endsWith('/**') && g.length > 3 && globMatch(g.slice(0, -3), n, FOLD_CASE))));
}

/** The files a rule speaks about: inside `paths` (every file when absent) and outside `except`. */
const covers = (rule, names) => (!rule.paths || matchesAny(rule.paths, names)) && !(rule.except && matchesAny(rule.except, names));

const HIT = 'hit';
const TIMEOUT = 'timeout';

/**
 * Does `rule` match one write? `names` holds every name of the target (lib/write-rules.mjs,
 * writeNames), empty when the target could not be named; `added` is the text the call writes and
 * `replaced` the text it takes out, so a content rule counts what the call ADDS: an edit beside an
 * old violation is not one more. Answers `hit`, `timeout` or null.
 */
export function matchWrite(rule, { names, added = '', replaced = '' }, clock) {
  if (rule.kind === 'path') return names.length && covers(rule, names) ? HIT : null;
  if (rule.kind === 'mode') return !names.length || covers(rule, names) ? HIT : null;
  if (rule.kind !== 'content') return null;
  if (names.length ? !covers(rule, names) : Boolean(rule.paths)) return null;
  const now = countMatches(rule, added, clock);
  if (now === null) return TIMEOUT;
  if (now === 0) return null;
  const before = replaced ? countMatches(rule, replaced, clock) : 0;
  if (before === null) return TIMEOUT;
  return now > before ? HIT : null;
}

/** Does `rule` match a shell command, in any of its spellings? Answers `hit`, `timeout` or null. */
export function matchCommand(rule, spellings, clock) {
  if (rule.kind !== 'command') return null;
  const counts = [...new Set(spellings)].map((text) => countMatches(rule, text, clock));
  if (counts.some((n) => n > 0)) return HIT;
  return counts.includes(null) ? TIMEOUT : null;
}

/** What a rule does with an answer: `block`, `warn`, or `report` (say it could not be checked). */
export function outcomeOf(rule, answer) {
  if (answer === HIT) return rule.action;
  return (rule.onTimeout ?? (rule.action === 'block' ? 'block' : 'report'));
}

/* ---------------------------------------------------------------- examples */

/** Run a rule's own examples: the ones that do not behave as written, with what happened. */
export function exampleFailures(rule) {
  const answer = (example) => {
    const clock = patternClock();
    if (rule.kind === 'command') return matchCommand(rule, [example], clock);
    if (rule.kind === 'content') return matchWrite({ ...rule, paths: undefined, except: undefined }, { names: [], added: example }, clock);
    return matchWrite(rule, { names: [example] }, clock);
  };
  const run = (list, wanted) => (list ?? []).map((example) => ({ example, wanted, got: answer(example) }))
    .filter(({ got }) => got === TIMEOUT || (got === HIT) !== (wanted === 'stops'));
  return [...run(rule.examples?.stops, 'stops'), ...run(rule.examples?.passes, 'passes')];
}
