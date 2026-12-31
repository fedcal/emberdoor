/**
 * The rules a file write is judged by, whichever tool makes it (ROADMAP M82).
 *
 * `hooks/guard-write.mjs` applies them to a Write, Edit or NotebookEdit call, and
 * `hooks/guard-bash.mjs` applies them to every write target a shell command names
 * (`lib/shell-writes.mjs`). There is one copy of each rule here, so a shell write cannot be
 * judged by a different list than a tool write:
 *  - where a write lands: the path relative to every governing root, as written and through
 *    symlinks (`writeNames`);
 *  - the secret scan: the detectors of `lib/secrets.mjs`, the vendor documentation examples
 *    allowlisted by value, and the one path exemption, for `.example`, `.sample` and `.template`
 *    files (`findSecret`, `secretExempt`);
 *  - the protected-path match: the project's globs, case folded where the volume folds case
 *    (`protectedGlob`);
 *  - Emberdoor's own switchboard files (`SWITCHBOARD`).
 * The reason texts live here too, so both gates say the same thing about the same rule.
 *
 * Node standard library only. Reads the disk (realpath, lstat, readlink); never writes.
 */
import { step } from './judge-budget.mjs';
import os from 'node:os';
import path from 'node:path';
import { isPlain, knownFolders, toolPath } from './drive-folder.mjs';
import { SECRETS, holdsSecret } from './secrets.mjs';
import { foldName } from './fold-name.mjs';
import { newPlaces, realPlace, realRoot } from './real-place.mjs';
import { STATE_DIRS } from './names.mjs';

// Case-insensitive volumes are the default on macOS and Windows: `.GitHub/Workflows/ci.yml`
// is the same file as `.github/workflows/ci.yml` there, so the protected-path match folds case.
// On a case-sensitive volume of either platform this only adds prompts, never removes one.
export const FOLD_CASE = process.platform === 'darwin' || process.platform === 'win32';

// Emberdoor's switchboard: config.json decides whether every gate is on, overrides.json switches a
// rule off, approvals.json satisfies the two-person rule, decisions.jsonl holds what a person decided.
// In the state folder under every name, there or not: one that is created later governs the project
// from that moment.
const STATE_DIR = STATE_DIRS.map((dir) => dir.replace('.', '\\.')).join('|');
export const SWITCHBOARD = new RegExp(`(^|[\\\\/])(?:${STATE_DIR})[\\\\/]+(?:(?:config|overrides|approvals)\\.json|decisions\\.jsonl)$`, 'i');
/** Is `name` one of those files, under any spelling a volume opens it by? */
export const isSwitchboardFile = (name) => SWITCHBOARD.test(foldName(name));

/**
 * The same files as globs, one per name and file: protected by the code, whatever a config lists. With them the answers
 * of a person on the industry (M132): a fact that says "no" ends the question before a hardware command or a release.
 * The last is the result of a simulation, which the hardware question repeats: only `emberdoor robotics simulate` writes it.
 */
export const ALWAYS_PROTECTED = Object.freeze(
  STATE_DIRS.flatMap((dir) => ['config.json', 'overrides.json', 'approvals.json', 'decisions.jsonl', 'industry/decisions/**', 'compliance/profile.json', 'robotics/simulation.json'].map((file) => `**/${dir}/${file}`)));

const EXAMPLE_FILE = /\.(example|sample|template)$/;

const posix = (p) => p.replace(/\\/g, '/');

// Glob to RegExp, one token at a time. The earlier chain of .replace() calls rewrote the
// double-star-slash token to `(?:.*/)?` and then ran the `*` and `?` rules over its own output,
// producing `([^/]:.[^/]*/)` — a pattern that needs a literal colon — so every glob starting
// with a double-star-slash, the default `**/*.lock` included, never matched anything.
function patternOf(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*' && glob[i + 2] === '/') { re += '(?:.*/)?'; i += 2; }
    else if (c === '*' && glob[i + 1] === '*') { re += '.*'; i += 1; }
    else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return re;
}

export function globMatch(glob, target, foldCase = false) {
  step(glob.length + target.length);
  return new RegExp(`^${patternOf(foldCase ? foldName(glob) : glob)}$`).test(foldCase ? foldName(target) : target);
}

/**
 * `abs` relative to the real project root after resolving symlinks: the real path of `abs` if
 * it exists, otherwise of its nearest existing ancestor with the missing tail re-appended
 * (lib/real-place.mjs). Null when it cannot be resolved or lands outside the project. POSIX separators.
 */
function realRelative(rootDir, abs, seen) {
  const root = realRoot(rootDir, seen);
  const real = root === null ? null : realPlace(abs, seen);
  if (real === null) return null;
  const out = path.relative(root, real);
  if (!out || out.startsWith('..') || path.isAbsolute(out)) return null;
  return posix(out);
}

/**
 * Every name a rule can match a write to `file` by.
 *
 * A relative `file` is relative to the session's working directory, as the tool resolves it, not
 * to each policy root: resolving it against every base judged a different file per base
 * (re-review of fdbe3cf, L1). `names` holds the file relative to EVERY governing root and to
 * the nearest repository, as written and as it really lands (through symlinks). A planted
 * `sub/.emberdoor/config.json` makes `sub` the nearest root, and judging paths against it alone let
 * a write to the outer `.github/workflows/` escape the outer project's protected paths.
 *
 * @param {{ policy: { root: string, chain: string[] }, stateRoot: string, cwd?: string, file: string, seen?: object }} where
 *        `seen` from newPlaces(), when several files are judged together
 * @returns {{ target: string, rel: string, names: string[], realRel: string|null }}
 */
export function writeNames({ policy, stateRoot, cwd, file, seen = newPlaces() }) {
  const target = path.resolve(cwd || stateRoot, file);
  const rel = posix(path.relative(policy.root, target));
  const bases = [...new Set([...policy.chain, stateRoot])];
  const inside = [...new Set(bases.flatMap((b) => [posix(path.relative(b, target)), realRelative(b, target, seen)])
    .filter((n) => n && !n.startsWith('..') && !path.isAbsolute(n)))];
  return {
    target,
    rel,
    names: inside.length ? inside : [rel],
    realRel: realRelative(policy.root, target, seen),
  };
}

/**
 * writeNames() for the file that a Write or an Edit names. On Windows `/c/p` can be a folder of a drive or the drive
 * itself, so both are judged: `names` and `targets` hold what each gives. `plain`: false for a name that can stand for
 * another file (lib/drive-folder.mjs).
 */
export function toolWrite({ policy, stateRoot, cwd, file }) {
  const places = [...new Set([file, toolPath(file)])].map((one) => writeNames({ policy, stateRoot, cwd, file: one }));
  return {
    ...places.at(-1),
    names: [...new Set(places.flatMap((p) => p.names))],
    targets: places.map((p) => p.target),
    plain: isPlain(file, knownFolders([cwd, policy.root, stateRoot, os.tmpdir(), os.homedir()])),
  };
}
/** The reason for asking about such a name. There is no override: it can be a file that no override covers. */
export const unplainReason = (what) =>
  `${what} by a name that Windows can read as another file: a part of it ends with a dot or a space, holds a second colon or is a short name such as \`PROGRA~1\`, or it starts with two slashes. ` +
  'So the gate cannot tell whether a protected file is written. Write the full plain path, on a drive or from the current folder, or confirm that this is the file you mean.';

/**
 * The one kind of path the secret scan skips: an `.example`, `.sample` or `.template` file.
 *
 * No directory is skipped. `plugins/emberdoor-core/hooks/` used to be, because the kernel quoted
 * credential shapes as test data, and the test was on the path relative to the project: in ANY
 * project a credential written under a directory of that name was never looked at, by either
 * gate (issue #180). The kernel and its tests now assemble such values at run time, and
 * test/secret-literals.test.mjs fails if a literal comes back.
 */
export const secretExempt = ({ rel }) => EXAMPLE_FILE.test(rel);

/**
 * The first detector `content` trips, or null. Every match is read, not just the first: a file
 * that opens with the documented AWS example and carries a live key further down used to be
 * waved through on the strength of the example. `includes` rather than equality, because a
 * pattern anchored on its key name (aws_secret_access_key = …) matches more than the credential.
 */
export function findSecret(content) {
  step(content.length * SECRETS.length);
  return detectorOf(content);
}
const detectorOf = (content) => SECRETS.find((s) => holdsSecret(s, content)) ?? null;

/**
 * Every text that `value` holds, one to a line, for findSecret(): each name of a field and each string as they are, a
 * name with its string (some credentials are only known beside their name), the strings one under the other, and the
 * JSON it is stored as.
 */
export function textsOf(value) {
  const names = [];
  const strings = [];
  const json = JSON.stringify(value, (name, v) => {
    names.push(name);
    if (typeof v === 'string') { names.push(`${name}=${v}`); strings.push(v); }
    return v;
  }, 2);
  return [...names, ...strings, json].join('\n');
}

const NOT_SHOWN = '(not shown: it looks like a credential)';
/** True when `text` looks like a credential. For short texts that go into a message or a log; it is no part of a judgement. */
export const looksSecret = (text) => detectorOf(String(text)) !== null;
/** A name from outside as a message may repeat it. */
export const shown = (name) => (looksSecret(name) ? NOT_SHOWN : String(name));
/** A value from outside as a message may repeat it, in JSON. */
export const shownJson = (value) => (looksSecret(textsOf(value)) ? NOT_SHOWN : JSON.stringify(value));

/**
 * The secret check of every place that stores text: the write gate, the shell gate, the memory
 * tools. Returns the detector that matched, or null. `cfg` is the governing configuration.
 */
export const secretIn = (cfg, text) => (cfg.enforcement !== 'off' && cfg.secretScan ? findSecret(text) : null);

const SECRET_ADVICE =
  'Move the value to an environment variable or a secret manager and reference it by name.\n' +
  'If this is a placeholder, make it obviously fake (e.g. "REDACTED") or use a .example file.';
/** An address of a database needs its form shown: only a placeholder that is the whole password counts (#314). */
const URL_ADVICE = `\nIn a database address the placeholder must be the whole password, such as \`${['postgres', '//app:REDACTED@localhost/shop'].join(':')}\`.`;

/**
 * `a` or `an` before a detector label. Every label of lib/secrets.mjs that starts with a vowel
 * letter is read with a vowel sound (AWS, Anthropic, OpenAI), and none that starts with a consonant
 * letter is; test/shell-writes-gate.test.mjs holds the expected article of each label.
 */
const article = (label) => (/^[aeiou]/i.test(label) ? 'an' : 'a');

/** The reason for a secret deny. `subject` says what was blocked (`this write`, a shell command). */
export const secretReason = (detector, subject = 'this write') =>
  `Emberdoor blocked ${subject}: it contains what looks like ${article(detector.label)} ${detector.label}.\n${SECRET_ADVICE}${detector.id === 'connection-string' ? URL_ADVICE : ''}`;

/**
 * Files whose writes are always asked: a project's own `protectedPaths` cannot leave them out, and an
 * override for `protected-path` does not cover them (REQ-DELIV-008). The delivery tenant file names
 * the programs a pipeline runs and the people who approve a release. It is asked and not denied,
 * unlike the switchboard above: a person edits it as part of the work.
 */
export const ALWAYS_ASKED = Object.freeze(STATE_DIRS.map((dir) => `**/${dir}/delivery.json`));
export const isAlwaysAsked = (glob) => ALWAYS_ASKED.includes(glob);

/** Characters of a name that all the globs together are matched against in the time of one step. */
const CHARS_IN_A_STEP = 4;

/**
 * Gives, for the names of a file, the first protected glob that one of them matches, or null. An always-asked file
 * comes first, then ALWAYS_PROTECTED; neither depends on `globs`, which a project may shorten, mistype or leave out.
 * The patterns are made once: a long command asks about thousands of names, and nearly all match none of them.
 */
export function protectedFinder(globs) {
  const list = [...ALWAYS_ASKED, ...ALWAYS_PROTECTED, ...(Array.isArray(globs) ? globs : [])];
  const sources = list.map((glob) => patternOf(FOLD_CASE ? foldName(glob) : glob));
  const any = new RegExp(`^(?:${sources.join('|')})$`);
  const each = sources.map((source) => new RegExp(`^${source}$`));
  return (names) => {
    step(names.reduce((sum, n) => sum + list.length + Math.ceil((n.length * list.length) / CHARS_IN_A_STEP), 0));
    const spelled = (FOLD_CASE ? names.map(foldName) : names).filter((n) => any.test(n));
    return spelled.length ? list.find((_, i) => spelled.some((n) => each[i].test(n))) : null;
  };
}
export const protectedGlob = (globs, names) => protectedFinder(globs)(names);

const ANSWERS = /(?:compliance\/profile\.json|industry\/decisions\/\*\*)$/;
const SIMULATION = /robotics\/simulation\.json$/;
const whyProtected = (hit) => (isAlwaysAsked(hit)
  ? 'This file names the programs a pipeline runs, the environments they reach and the people who approve, so a change to it is always confirmed by a person. Confirm only if you asked for this change.'
  : ANSWERS.test(hit)
    ? 'It holds what a person answered about this project, and a "false" in it can end the question before a command that reaches a machine or before a release. Read the change, and confirm only if these are your answers.'
    : SIMULATION.test(hit)
      ? 'It holds the result of the last simulation, which `emberdoor robotics simulate` writes and the question before a hardware command repeats. A change by hand makes that question say something nobody measured.'
    : 'Changes here affect CI, dependency integrity, applied migrations or the checks that judge the code (lint, format, coverage thresholds). Confirm this is intended.');
/** The reason for a protected-path escalation: the path, where it really lands, and the pattern. */
export function protectedReason({ rel, realRel, hit }) {
  const shown = realRel && realRel !== rel ? `\`${rel}\` (resolves to \`${realRel}\`)` : `\`${rel}\``;
  return `${shown} matches the protected pattern \`${hit}\`.\n${whyProtected(hit)}`;
}

/** The reason for the always-asked, never-overridable switchboard escalation of guard-write. */
export const switchboardReason = (rel) =>
  `\`${rel}\` is part of Emberdoor's own configuration, which decides whether every Emberdoor gate is on and what it lets through, so a change to it is always confirmed by a person.\n` +
  'Confirm only if you asked for this change.';
