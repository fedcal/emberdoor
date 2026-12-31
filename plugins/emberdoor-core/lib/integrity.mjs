/**
 * Hook integrity manifest — `hooks/integrity.json` (ROADMAP M07, idea 4 of §4.3).
 *
 * A hook runs without anybody asking it to, so a hook script that changed after release is
 * code the user never reviewed. The manifest pins a sha256 for:
 *
 *   - `hooks/hooks.json` itself, and every file under `hooks/` except the manifest;
 *   - every script a `command` hook's `args` point at through `${CLAUDE_PLUGIN_ROOT}`;
 *   - every file those scripts import by a relative path, transitively (`lib/emberdoor.mjs`
 *     runs inside every core hook, so leaving it out would pin the door and not the room);
 *   - the data files a gate decides on (GATE_DATA), where the plugin ships them;
 *   - every `hooks.json` entry, hashed from its parsed, key-sorted JSON, so a drifted matcher
 *     or timeout is named by event rather than as "hooks.json changed";
 *   - the checker itself, where the plugin ships it: `lib/integrity.mjs` and `lib/doctor-checks.mjs`
 *     (and what they import) under `files`, and, when a repository root is given, the
 *     repository's `scripts/hook-integrity.mjs` under `checkers` (repository-relative). An
 *     installed plugin has no repository, so `checkers` is reported as unmeasured, never drift.
 *
 * What `match` proves, and what it does not: the covered files hash to what the manifest beside
 * them says. That catches an edit nobody regenerated the manifest for. It does NOT catch someone
 * who can write the plugin directory and simply regenerates or hand-edits the manifest, or edits
 * the checker: the manifest lives in the same writable tree it vouches for. In this repository
 * `scripts/validate-assets.mjs` therefore also compares the manifest with the one committed at
 * HEAD (`readCommittedManifest`, `compareToCommitted`) and warns, file by file, about every pin
 * that changed in the working tree, so a regeneration is a reviewed diff rather than silence.
 *
 * Line endings: a Windows checkout with `core.autocrlf=true` rewrites LF to CRLF in the working
 * tree. Every file is hashed after replacing CRLF with LF, decoded as latin1 so arbitrary bytes
 * round-trip losslessly. A change that only converts line endings is therefore deliberately
 * invisible; every other single-byte change is not.
 *
 * Statuses: `match`, `drift` (something differs; each problem names the file), `could-not-measure`
 * (no manifest, or one that does not parse), `no-hooks` (the plugin wires no hooks).
 * Zero dependencies; used by `scripts/validate-assets.mjs`, `scripts/hook-integrity.mjs` and
 * `emberdoor doctor`.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { runGit } from './safe-git.mjs';

export const MANIFEST = 'integrity.json';
export const ALGORITHM = 'sha256';
const NORMALISATION = 'CRLF to LF before hashing; bytes otherwise exact';
const ROOT_VAR = '${CLAUDE_PLUGIN_ROOT}';
/** Checker files pinned when the plugin ships them (plugin-relative). */
const PLUGIN_CHECKERS = ['lib/integrity.mjs', 'lib/doctor-checks.mjs'];
/** Data that says what a gate asks or denies (plugin-relative). A gate that reads a new file adds it here. */
const GATE_DATA = ['data/environmental-claims.json', 'data/outward-tools.json', 'profiles/scales.json', 'data/active-test-programs.json', 'registers/test-authorisations.json', 'registers/security-tests.json', 'registers/production-changes.json'];
/** Checker files outside any plugin, pinned in the checker's own plugin (repository-relative). */
const REPO_CHECKERS = ['scripts/hook-integrity.mjs'];
const SCRIPT = /\.(mjs|cjs|js|sh|bash|py)$/;
const IMPORTS = [
  /\b(?:import|export)\s[^'"`;]*?\bfrom\s*['"](\.{1,2}\/[^'"]+)['"]/g,
  /\bimport\s*\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g,
  /\bimport\s+['"](\.{1,2}\/[^'"]+)['"]/g,
];

/** sha256 of the bytes with CRLF normalised to LF. */
export function hashText(buffer) {
  const normalised = Buffer.from(buffer.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
  return crypto.createHash(ALGORITHM).update(normalised).digest('hex');
}

/** JSON with object keys sorted at every depth, so equal entries hash equally. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const posix = (p) => p.split(path.sep).join('/');
const inside = (root, file) => {
  const rel = path.relative(root, file);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
};

function readHooksConfig(root) {
  const file = path.join(root, 'hooks', 'hooks.json');
  if (!fs.existsSync(file)) return { present: false };
  try {
    return { present: true, cfg: JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch (e) {
    return { present: true, error: `hooks/hooks.json does not parse: ${e.message}` };
  }
}

function eachHook(cfg, visit) {
  for (const [event, entries] of Object.entries(cfg?.hooks || {})) {
    (Array.isArray(entries) ? entries : []).forEach((entry, i) => {
      (entry?.hooks || []).forEach((hook, j) => visit({ event, entry, hook, key: `${event}#${i}.${j}` }));
    });
  }
}

function wiredScripts(root, cfg) {
  const out = [];
  eachHook(cfg, ({ hook }) => {
    for (const raw of hook?.args || []) {
      const arg = String(raw);
      if (!arg.includes(ROOT_VAR) || !SCRIPT.test(arg)) continue;
      out.push(path.join(root, arg.replaceAll(`${ROOT_VAR}/`, '').replaceAll(ROOT_VAR, '.')));
    }
  });
  return out;
}

function relativeImports(file) {
  let source;
  try { source = fs.readFileSync(file, 'utf8'); } catch { return []; }
  const found = [];
  for (const re of IMPORTS) {
    for (const m of source.matchAll(re)) found.push(path.resolve(path.dirname(file), m[1]));
  }
  return found;
}

/**
 * The files the manifest covers, as sorted posix paths relative to the plugin root.
 * `error` is set when hooks.json exists but cannot be read.
 */
export function coveredFiles(root) {
  const { present, cfg, error } = readHooksConfig(root);
  if (!present) return { present, files: [] };
  // An unparseable hooks.json is still hashed: an edit that broke it is drift, named.
  
  const hooksDir = path.join(root, 'hooks');
  const queue = [
    ...fs.readdirSync(hooksDir).filter((f) => f !== MANIFEST).map((f) => path.join(hooksDir, f))
      .filter((f) => fs.statSync(f).isFile()),
    ...wiredScripts(root, cfg),
    ...[...PLUGIN_CHECKERS, ...GATE_DATA].map((f) => path.join(root, f)),
  ];
  const seen = new Set();
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file) || !inside(root, file) || !fs.existsSync(file)) continue;
    seen.add(file);
    if (SCRIPT.test(file)) queue.push(...relativeImports(file));
  }
  // A wired script that is missing is still listed, so the manifest records the intent and a
  // check reports it as absent rather than forgetting it.
  for (const f of wiredScripts(root, cfg)) if (inside(root, f)) seen.add(f);
  return { present, error, files: [...seen].map((f) => posix(path.relative(root, f))).sort() };
}

/**
 * The repository-level checker files this plugin pins: only the plugin that ships
 * `lib/integrity.mjs`, and only when a repository root is known. Keys are repository-relative.
 */
function repoCheckers(root, repoRoot) {
  if (!repoRoot || !fs.existsSync(path.join(root, PLUGIN_CHECKERS[0]))) return null;
  const hashes = {};
  for (const rel of REPO_CHECKERS) {
    const file = path.join(repoRoot, rel);
    if (fs.existsSync(file)) hashes[rel] = hashText(fs.readFileSync(file));
  }
  return hashes;
}

/** The manifest for the tree as it is now; throws when hooks.json does not parse. */
export function buildManifest(root, { repoRoot } = {}) {
  const { error } = coveredFiles(root);
  if (error) throw new Error(error);
  return measure(root, repoRoot);
}

function measure(root, repoRoot) {
  const { present, files } = coveredFiles(root);
  if (!present) return null;
  const hashes = {};
  for (const rel of files) {
    const file = path.join(root, rel);
    if (fs.existsSync(file)) hashes[rel] = hashText(fs.readFileSync(file));
  }
  const entries = {};
  const { cfg } = readHooksConfig(root);
  eachHook(cfg, ({ entry, hook, key }) => {
    entries[key] = crypto.createHash(ALGORITHM)
      .update(canonical({ matcher: entry.matcher ?? null, hook })).digest('hex');
  });
  const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  const checkers = repoCheckers(root, repoRoot);
  return {
    algorithm: ALGORITHM, normalisation: NORMALISATION, files: sorted(hashes), entries: sorted(entries),
    ...(checkers && { checkers: sorted(checkers) }),
  };
}

/** Write the manifest; returns its path, or null when the plugin wires no hooks. */
export function writeManifest(root, { repoRoot } = {}) {
  const manifest = buildManifest(root, { repoRoot });
  if (!manifest) return null;
  const file = path.join(root, 'hooks', MANIFEST);
  fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
  return file;
}

function diff(kind, expected, actual, label) {
  const problems = [];
  for (const [k, want] of Object.entries(expected)) {
    if (!(k in actual)) problems.push({ file: label(k), message: `listed in hooks/${MANIFEST} but absent from the tree` });
    else if (actual[k] !== want) problems.push({ file: label(k), message: `${kind} ${ALGORITHM} differs from hooks/${MANIFEST}` });
  }
  for (const k of Object.keys(actual)) {
    if (!(k in expected)) problems.push({ file: label(k), message: `not in hooks/${MANIFEST}` });
  }
  return problems;
}

/**
 * Compare the tree against its manifest. Never throws. With `repoRoot`, the repository-level
 * checkers are measured too; without it they are listed in `unmeasured`, never as drift, and so is a
 * GATE_DATA file that the manifest does not pin.
 */
export function checkIntegrity(root, { repoRoot } = {}) {
  const manifestFile = path.join(root, 'hooks', MANIFEST);
  const actual = measure(root, repoRoot);
  if (!actual) return { status: 'no-hooks', problems: [] };
  if (!fs.existsSync(manifestFile)) {
    return { status: 'could-not-measure', problems: [{ file: `hooks/${MANIFEST}`, message: 'manifest absent' }] };
  }
  let expected;
  try {
    expected = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  } catch (e) {
    return { status: 'could-not-measure', problems: [{ file: `hooks/${MANIFEST}`, message: `manifest does not parse: ${e.message}` }] };
  }
  if (expected?.algorithm !== ALGORITHM || typeof expected.files !== 'object' || typeof expected.entries !== 'object') {
    return { status: 'could-not-measure', problems: [{ file: `hooks/${MANIFEST}`, message: `manifest is not a ${ALGORITHM} files/entries manifest` }] };
  }
  const measuredCheckers = Boolean(actual.checkers);
  // `emberdoor doctor` also reads installed plugins of older releases, whose manifest knows no data file.
  const unpinned = repoRoot ? [] : GATE_DATA.filter((k) => k in actual.files && !(k in expected.files));
  const files = Object.fromEntries(Object.entries(actual.files).filter(([k]) => !unpinned.includes(k)));
  const problems = [
    ...diff('file', expected.files || {}, files, (k) => k),
    ...diff('entry', expected.entries || {}, actual.entries, (k) => `hooks/hooks.json entry ${k}`),
    ...(measuredCheckers
      ? diff('checker', expected.checkers || {}, actual.checkers, (k) => posix(path.relative(root, path.join(repoRoot, k))))
      : []),
  ];
  const unmeasured = [...unpinned, ...(measuredCheckers ? [] : Object.keys(expected.checkers || {}))];
  return {
    status: problems.length ? 'drift' : 'match', problems, unmeasured,
    files: Object.keys(files).length + Object.keys(actual.checkers || {}).length,
    entries: Object.keys(actual.entries).length,
  };
}

/**
 * Compare the working-tree manifest text with the one committed at HEAD. Pure.
 * `committed` is `{ text }`, or `{ absent }` with `no-git`, `no-head` or `not-in-head`.
 * Returns `{ status, changed }`: `same`, `changed` (with every pin that differs, by key),
 * `not-committed`, `no-git`, or `unreadable` when either side does not parse.
 */
export function compareToCommitted(workingText, committed) {
  if (committed?.absent === 'not-in-head' || committed?.absent === 'no-head') return { status: 'not-committed', changed: [] };
  if (committed?.absent) return { status: 'no-git', changed: [] };
  let now;
  let then;
  try {
    now = JSON.parse(workingText);
    then = JSON.parse(committed.text);
  } catch {
    return { status: 'unreadable', changed: [] };
  }
  const changed = [];
  for (const section of ['files', 'entries', 'checkers']) {
    const a = then?.[section] || {};
    const b = now?.[section] || {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (a[k] !== b[k]) changed.push(`${section}:${k}${!(k in a) ? ' (new)' : !(k in b) ? ' (removed)' : ''}`);
    }
  }
  return { status: changed.length ? 'changed' : 'same', changed: changed.sort() };
}

/**
 * The plugin's manifest as committed at HEAD, read with git. `runGit` drops any `GIT_*` variable, so
 * an outer hook or worktree cannot point the read at another repository.
 */
export function readCommittedManifest(root) {
  const cwd = path.join(root, 'hooks');
  const git = (args) => runGit(cwd, args);
  try { git(['rev-parse', '--is-inside-work-tree']); } catch { return { absent: 'no-git' }; }
  try { git(['rev-parse', '--verify', '-q', 'HEAD']); } catch { return { absent: 'no-head' }; }
  try { git(['cat-file', '-e', `HEAD:./${MANIFEST}`]); } catch { return { absent: 'not-in-head' }; }
  try { return { text: git(['cat-file', 'blob', `HEAD:./${MANIFEST}`]) }; } catch { return { absent: 'not-in-head' }; }
}
