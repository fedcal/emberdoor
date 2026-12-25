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
import fs from 'node:fs';
import path from 'node:path';
import { SECRETS, DOCUMENTED_EXAMPLES, secretMatches } from './secrets.mjs';
import { foldName } from './fold-name.mjs';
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

/** The same files as globs, one per name and file: protected by the code, whatever a config lists. */
export const ALWAYS_PROTECTED = Object.freeze(
  STATE_DIRS.flatMap((dir) => ['config.json', 'overrides.json', 'approvals.json', 'decisions.jsonl'].map((file) => `**/${dir}/${file}`)));

const EXAMPLE_FILE = /\.(example|sample|template)$/;
const MAX_SYMLINK_HOPS = 40;

const posix = (p) => p.replace(/\\/g, '/');

// Glob to RegExp, one token at a time. The earlier chain of .replace() calls rewrote the
// double-star-slash token to `(?:.*/)?` and then ran the `*` and `?` rules over its own output,
// producing `([^/]:.[^/]*/)` — a pattern that needs a literal colon — so every glob starting
// with a double-star-slash, the default `**/*.lock` included, never matched anything.
export function globMatch(glob, target, foldCase = false) {
  if (foldCase) return globMatch(foldName(glob), foldName(target));
  step(glob.length + target.length);
  let re = '';
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*' && glob[i + 2] === '/') { re += '(?:.*/)?'; i += 2; }
    else if (c === '*' && glob[i + 1] === '*') { re += '.*'; i += 1; }
    else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`).test(target);
}

/** Where a dangling symlink at `p` points, or null when `p` is not a symlink. */
function linkTarget(p) {
  try {
    if (fs.lstatSync(p).isSymbolicLink()) return path.resolve(path.dirname(p), fs.readlinkSync(p));
  } catch { /* not there */ }
  return null;
}

/**
 * `abs` relative to the real project root after resolving symlinks: the real path of `abs` if
 * it exists, otherwise of its nearest existing ancestor with the missing tail re-appended.
 * Null when it cannot be resolved or lands outside the project. POSIX separators.
 */
export function realRelative(rootDir, abs) {
  let realRoot;
  try { realRoot = fs.realpathSync.native(rootDir); } catch { return null; }
  let cur = abs;
  let tail = [];
  let real = null;
  let hops = 0;
  while (real === null) {
    step(cur.length + tail.length);
    try { real = fs.realpathSync.native(cur); } catch {
      // A dangling symlink (`y.json -> .emberdoor/approvals.json` before that file exists) still
      // says where the write lands: follow it (re-review of fdbe3cf).
      const link = linkTarget(cur);
      if (link && hops < MAX_SYMLINK_HOPS) { hops += 1; cur = link; continue; }
      const parent = path.dirname(cur);
      if (parent === cur) return null;
      tail = [path.basename(cur), ...tail];
      cur = parent;
    }
  }
  const out = path.relative(realRoot, path.join(real, ...tail));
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
 * @param {{ policy: { root: string, chain: string[] }, stateRoot: string, cwd?: string, file: string }} where
 * @returns {{ target: string, rel: string, names: string[], realRel: string|null }}
 */
export function writeNames({ policy, stateRoot, cwd, file }) {
  const target = path.resolve(cwd || stateRoot, file);
  const rel = posix(path.relative(policy.root, target));
  const bases = [...new Set([...policy.chain, stateRoot])];
  const inside = [...new Set(bases.flatMap((b) => [posix(path.relative(b, target)), realRelative(b, target)])
    .filter((n) => n && !n.startsWith('..') && !path.isAbsolute(n)))];
  return {
    target,
    rel,
    names: inside.length ? inside : [rel],
    realRel: realRelative(policy.root, target),
  };
}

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
  for (const s of SECRETS) {
    if (secretMatches(s, content).some((m) => !DOCUMENTED_EXAMPLES.some((example) => m.includes(example)))) return s;
  }
  return null;
}

/**
 * The secret check of every place that stores text: the write gate, the shell gate, the memory
 * tools. Returns the detector that matched, or null. `cfg` is the governing configuration.
 */
export const secretIn = (cfg, text) => (cfg.enforcement !== 'off' && cfg.secretScan ? findSecret(text) : null);

const SECRET_ADVICE =
  'Move the value to an environment variable or a secret manager and reference it by name.\n' +
  'If this is a placeholder, make it obviously fake (e.g. "REDACTED") or use a .example file.';

/**
 * `a` or `an` before a detector label. Every label of lib/secrets.mjs that starts with a vowel
 * letter is read with a vowel sound (AWS, Anthropic, OpenAI), and none that starts with a consonant
 * letter is; test/shell-writes-gate.test.mjs holds the expected article of each label.
 */
const article = (label) => (/^[aeiou]/i.test(label) ? 'an' : 'a');

/** The reason for a secret deny. `subject` says what was blocked (`this write`, a shell command). */
export const secretReason = (detector, subject = 'this write') =>
  `Emberdoor blocked ${subject}: it contains what looks like ${article(detector.label)} ${detector.label}.\n${SECRET_ADVICE}`;

/**
 * Files whose writes are always asked: a project's own `protectedPaths` cannot leave them out, and an
 * override for `protected-path` does not cover them (REQ-DELIV-008). The delivery tenant file names
 * the programs a pipeline runs and the people who approve a release. It is asked and not denied,
 * unlike the switchboard above: a person edits it as part of the work.
 */
export const ALWAYS_ASKED = Object.freeze(STATE_DIRS.map((dir) => `**/${dir}/delivery.json`));
export const isAlwaysAsked = (glob) => ALWAYS_ASKED.includes(glob);

/**
 * The first protected glob one of `names` matches, or null. An always-asked file comes first, then
 * ALWAYS_PROTECTED; neither depends on `globs`, which a project may shorten, mistype or leave out.
 */
export const protectedGlob = (globs, names) =>
  [...ALWAYS_ASKED, ...ALWAYS_PROTECTED, ...(Array.isArray(globs) ? globs : [])].find((g) => names.some((n) => globMatch(g, n, FOLD_CASE))) ?? null;

/** The reason for a protected-path escalation: the path, where it really lands, and the pattern. */
export function protectedReason({ rel, realRel, hit }) {
  const shown = realRel && realRel !== rel ? `\`${rel}\` (resolves to \`${realRel}\`)` : `\`${rel}\``;
  return `${shown} matches the protected pattern \`${hit}\`.\n` +
    (isAlwaysAsked(hit)
      ? 'This file names the programs a pipeline runs, the environments they reach and the people who approve, so a change to it is always confirmed by a person. Confirm only if you asked for this change.'
      : 'Changes here affect CI, dependency integrity, applied migrations or the checks that judge the code (lint, format, coverage thresholds). Confirm this is intended.');
}

/** The reason for the always-asked, never-overridable switchboard escalation of guard-write. */
export const switchboardReason = (rel) =>
  `\`${rel}\` is part of Emberdoor's own configuration, which decides whether every Emberdoor gate is on and what it lets through, so a change to it is always confirmed by a person.\n` +
  'Confirm only if you asked for this change.';
