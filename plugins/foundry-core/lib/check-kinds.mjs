/**
 * The in-process pack.v2 check kinds (ROADMAP M12, §4.7): glob, regex and json-path.
 * Node standard library only. lib/checks.mjs calls these; nothing else should.
 *
 *   specProblem(spec)          why an in-process spec cannot run, or null.
 *   runInProcess(spec, root)   { code, heuristic, overflow, why, evidence[] }.
 *   globToRegExp(glob)         the glob dialect: * ? ** {a,b}, forward slashes only.
 *   parseJsonPath(expr)        the json-path subset: $ .key ['key'] [index].
 *
 * THE CODES are the ones a script exits with (§2.3): 0 the expectation holds, 1 it does not,
 * 2 could not measure (no input file, unreadable, unparseable). A check that expects ABSENCE and
 * finds nothing has inferred "absent, therefore clean", so it is heuristic and its 0 becomes
 * review in the runner, never pass (§2.3, fact-0006).
 *
 * Every target is relative to the project root, with forward slashes, and may not leave it.
 * The walk skips .git and node_modules, never follows a symbolic link, and stops at MAX_WALK
 * entries, which the runner reports as output-overflow rather than as a partial answer.
 */

import fs from 'node:fs';
import path from 'node:path';

export const IN_PROCESS_KINDS = Object.freeze(['glob', 'regex', 'json-path']);
export const EXPECTS = Object.freeze(['present', 'absent']);
export const MAX_WALK = 50_000;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_EVIDENCE = 20;
export const MAX_MATCHES = 10_000;
export const PATTERN_MAX = 500;

const SKIP_DIRS = new Set(['.git', 'node_modules']);
const FLAGS = /^[imsu]*$/;
const WILDCARD = /[*?{]/;
const EXCERPT = 200;

const esc = (s) => s.replace(/[.+^$()|[\]\\]/g, '\\$&');
const clip = (s) => (s.length <= EXCERPT ? s : `${s.slice(0, EXCERPT - 1)}…`);

/** The glob dialect as an anchored RegExp over forward-slash relative paths. */
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i += 1) {
    const ch = glob[i];
    if (ch === '*' && glob[i + 1] === '*' && (i === 0 || glob[i - 1] === '/')) {
      if (glob[i + 2] === '/') { re += '(?:[^/]+/)*'; i += 2; continue; }
      if (i + 2 === glob.length) { re += '.*'; i += 1; continue; }
    }
    if (ch === '*') re += '[^/]*';
    else if (ch === '?') re += '[^/]';
    else if (ch === '{' && glob.indexOf('}', i) > i) {
      const close = glob.indexOf('}', i);
      re += `(?:${glob.slice(i + 1, close).split(',').map(esc).join('|')})`;
      i = close;
    } else re += esc(ch);
  }
  return new RegExp(`^${re}$`);
}

/** The json-path subset, as a list of keys and indexes; null when the expression is outside it. */
export function parseJsonPath(expr) {
  if (typeof expr !== 'string' || expr[0] !== '$') return null;
  const steps = [];
  let i = 1;
  while (i < expr.length) {
    const rest = expr.slice(i);
    const dot = /^\.([A-Za-z_$][\w$-]*)/.exec(rest);
    const bracket = /^\[(?:(\d+)|'([^'\\]*)'|"([^"\\]*)")\]/.exec(rest);
    if (dot) { steps.push(dot[1]); i += dot[0].length; } else if (bracket) {
      steps.push(bracket[1] !== undefined ? Number(bracket[1]) : (bracket[2] ?? bracket[3]));
      i += bracket[0].length;
    } else return null;
  }
  return steps;
}

/** A target is relative, forward-slash, inside the root. Returns the normalised form or null. */
export function confineTarget(raw) {
  if (typeof raw !== 'string' || !raw || raw.includes('\0')) return null;
  if (path.isAbsolute(raw) || path.win32.isAbsolute(raw)) return null;
  const parts = raw.replace(/\\/g, '/').split('/');
  if (parts.some((p) => p === '..')) return null;
  const normal = path.posix.normalize(parts.join('/'));
  return normal === '.' || normal.startsWith('../') ? null : normal.replace(/^\.\//, '');
}

/** Why an in-process spec cannot run, or null. Shared with the pack validator. */
export function specProblem(spec) {
  const kind = spec.kind;
  if (!IN_PROCESS_KINDS.includes(kind)) return `kind ${JSON.stringify(kind)} is not an in-process kind`;
  if (!confineTarget(spec.target)) return 'target must be a relative path inside the project root, without ..';
  if (spec.expect !== undefined && !EXPECTS.includes(spec.expect)) return `expect must be one of ${EXPECTS.join(', ')}`;
  if (spec.heuristic !== undefined && typeof spec.heuristic !== 'boolean') return 'heuristic must be true or false';
  if (kind === 'regex') {
    if (typeof spec.pattern !== 'string' || !spec.pattern || spec.pattern.length > PATTERN_MAX) return `regex needs a pattern of 1-${PATTERN_MAX} characters`;
    if (spec.flags !== undefined && (typeof spec.flags !== 'string' || !FLAGS.test(spec.flags))) return 'flags may contain only i, m, s and u';
    try { new RegExp(spec.pattern, spec.flags ?? ''); } catch (e) { return `pattern does not compile: ${e.message}`; }
  } else if (spec.pattern !== undefined || spec.flags !== undefined) return `pattern and flags belong to regex, not ${kind}`;
  if (kind === 'json-path') {
    if (WILDCARD.test(spec.target)) return 'a json-path target names one file, not a glob';
    if (!parseJsonPath(spec.path)) return 'path must use the subset $ .key [\'key\'] [index]';
    if (spec.equals !== undefined && spec.expect === 'absent') return 'equals cannot be combined with expect absent';
  } else if (spec.path !== undefined || spec.equals !== undefined) return `path and equals belong to json-path, not ${kind}`;
  return null;
}

/** A link is not followed; one that leads to a folder may hide files the glob was meant to find. */
const leadsToFolder = (f) => { try { return fs.statSync(f).isDirectory(); } catch { return false; } };

/**
 * Files under root matching the glob. { files, unread, overflow, rootMissing }. `unread` names what a
 * match may hide behind: a folder that cannot be opened, or a link, which is not followed.
 */
export function matchFiles(root, glob, { max = MAX_WALK } = {}) {
  try { if (!fs.statSync(root).isDirectory()) return { files: [], rootMissing: true }; } catch { return { files: [], rootMissing: true }; }
  if (!WILDCARD.test(glob)) {
    try { return { files: fs.lstatSync(path.join(root, ...glob.split('/'))).isFile() ? [glob] : [] }; } catch { return { files: [] }; }
  }
  const segments = glob.split('/');
  const fixed = segments.slice(0, segments.findIndex((s) => WILDCARD.test(s))).join('/');
  const re = globToRegExp(glob);
  const files = [];
  const unread = [];
  const below = (r) => glob.includes('**') || segments.length > r.split('/').length;
  const stack = [fixed];
  let seen = 0;
  while (stack.length) {
    const rel = stack.pop();
    let entries = [];
    try { entries = fs.readdirSync(path.join(root, ...rel.split('/').filter(Boolean)), { withFileTypes: true }); } catch (e) { if (e.code !== 'ENOENT') unread.push(rel); continue; }
    for (const e of entries) {
      seen += 1;
      if (seen > max) return { files, unread, overflow: true };
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory() && !SKIP_DIRS.has(e.name)) stack.push(r);
      else if (e.isFile() && re.test(r)) files.push(r);
      else if (e.isSymbolicLink() && !SKIP_DIRS.has(e.name) && (re.test(r) || (below(r) && leadsToFolder(path.join(root, r))))) unread.push(r);
    }
  }
  return { files: files.sort(), unread: unread.sort() };
}

const verdict = (found, expect) => {
  if (expect === 'absent') return found ? { code: 1, heuristic: false } : { code: 0, heuristic: true };
  return { code: found ? 0 : 1, heuristic: false };
};

function runGlob(spec, root) {
  const expect = spec.expect ?? 'present';
  const m = matchFiles(root, spec.target);
  const evidence = [{ kind: 'command', ref: clip(`glob ${spec.target} (expect ${expect})`) }];
  if (m.rootMissing) return { code: 2, why: 'the project root is not a directory', evidence };
  if (m.overflow) return { overflow: true, evidence };
  evidence.push({ kind: 'measurement', ref: `${m.files.length} file(s) match` });
  for (const f of m.files.slice(0, MAX_EVIDENCE)) evidence.push({ kind: 'file', ref: f });
  return { ...verdict(m.files.length > 0, expect), evidence };
}

/** Read a text file, BOM stripped and CRLF normalised; null when unreadable or over the cap. */
function readText(file) {
  try {
    if (fs.statSync(file).size > MAX_FILE_BYTES) return null;
    return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  } catch {
    return null;
  }
}

function runRegex(spec, root) {
  const expect = spec.expect ?? 'present';
  const evidence = [{ kind: 'command', ref: clip(`regex /${spec.pattern}/${spec.flags ?? ''} in ${spec.target} (expect ${expect})`) }];
  const m = matchFiles(root, spec.target);
  if (m.rootMissing) return { code: 2, why: 'the project root is not a directory', evidence };
  if (m.overflow) return { overflow: true, evidence };
  let read = 0;
  let hits = 0;
  const shown = [];
  for (const rel of m.files) {
    const text = readText(path.join(root, ...rel.split('/')));
    if (text === null) continue;
    read += 1;
    const re = new RegExp(spec.pattern, `${spec.flags ?? ''}g`);
    for (let x = re.exec(text); x && hits < MAX_MATCHES; x = re.exec(text)) {
      if (x[0] === '') re.lastIndex += 1;
      hits += 1;
      if (shown.length < MAX_EVIDENCE) {
        const line = text.slice(0, x.index).split('\n').length;
        shown.push({ kind: 'file', ref: `${rel}:${line}`, excerpt: clip(text.split('\n')[line - 1]) });
      }
    }
  }
  if (!read) return { code: 2, why: m.files.length ? 'no matching file could be read under the size cap' : 'no file matches the target', evidence };
  evidence.push({ kind: 'measurement', ref: `${hits} match(es) in ${read} file(s) read` }, ...shown);
  return { ...verdict(hits > 0, expect), evidence };
}

function lookup(doc, steps) {
  let cur = doc;
  for (const step of steps) {
    const ok = typeof step === 'number'
      ? Array.isArray(cur) && step < cur.length
      : cur !== null && typeof cur === 'object' && !Array.isArray(cur) && Object.hasOwn(cur, step);
    if (!ok) return { found: false };
    cur = cur[step];
  }
  return { found: true, value: cur };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function runJsonPath(spec, root) {
  const expect = spec.expect ?? 'present';
  const evidence = [{ kind: 'command', ref: clip(`json-path ${spec.path} in ${spec.target} (expect ${spec.equals !== undefined ? `equals ${JSON.stringify(spec.equals)}` : expect})`) }];
  const text = readText(path.join(root, ...spec.target.split('/')));
  if (text === null) return { code: 2, why: `${spec.target} is missing, unreadable or over the size cap`, evidence };
  let doc;
  try { doc = JSON.parse(text); } catch { return { code: 2, why: `${spec.target} is not valid JSON`, evidence }; }
  const hit = lookup(doc, parseJsonPath(spec.path));
  evidence.push({ kind: 'file', ref: spec.target, ...(hit.found ? { excerpt: clip(JSON.stringify(hit.value) ?? 'undefined') } : {}) });
  if (spec.equals !== undefined) return { code: hit.found && same(hit.value, spec.equals) ? 0 : 1, heuristic: false, evidence };
  return { ...verdict(hit.found, expect), evidence };
}

/** Run one in-process check against the project root. The spec must already pass specProblem(). */
export function runInProcess(spec, root) {
  if (spec.kind === 'glob') return runGlob(spec, root);
  if (spec.kind === 'regex') return runRegex(spec, root);
  return runJsonPath(spec, root);
}
