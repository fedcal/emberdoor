import fs from 'node:fs';
import path from 'node:path';
import { ok, cnm, guard, dict } from './result.mjs';
import { decodeText, normalizeNewlines } from './text.mjs';
import { parseCidr, parseIp } from './cidr.mjs';

/**
 * sshd_config semantics, as modelled in research-02 C15 (confidence high):
 *  - `Include` globs expand in lexical order, in place, where the directive stands;
 *  - the first value obtained for a keyword wins (so a drop-in included at the top
 *    beats a later line in the main file; this is the 50-cloud-init.conf case);
 *  - keywords listed in ACCUMULATING collect every value instead [UNVERIFIED list];
 *  - a `Match` block scopes the lines after it until the next `Match`, or the end
 *    of the file that contains it.
 * Modelling choice, also [UNVERIFIED] against sshd source: when a Match block applies
 * to the connection described by `context`, its values override global ones.
 * `sshd -T -C ...` on the host is the ground truth; this module answers offline.
 * Conditions that cannot be decided from `context` are reported in `unresolved`,
 * never guessed.
 */

export const ACCUMULATING = Object.freeze(['acceptenv', 'hostkey', 'hostcertificate', 'listenaddress', 'port', 'setenv']);
export const MAX_INCLUDE_DEPTH = 16;

const MATCH_ATTRS = new Set(['user', 'group', 'host', 'address', 'localaddress', 'localport', 'rdomain']);

function tokenizeLine(text) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    if (/\s/.test(text[i])) { i += 1; continue; }
    if (text[i] === '#') break;
    let tok = '';
    while (i < text.length && !/\s/.test(text[i])) {
      if (text[i] === '"') {
        const close = text.indexOf('"', i + 1);
        if (close === -1) return null;
        tok += text.slice(i + 1, close);
        i = close + 1;
      } else {
        tok += text[i];
        i += 1;
      }
    }
    out.push(tok);
  }
  return out;
}

function parseMatch(args, where) {
  if (args.length === 0) return cnm('bad-match', 'Match has no criteria', where.line);
  const criteria = [];
  for (let i = 0; i < args.length;) {
    const attr = args[i].toLowerCase();
    if (attr === 'all') {
      if (args.length !== 1) return cnm('bad-match', '"all" cannot be combined', where.line);
      return ok({ criteria: [{ attr: 'all', patterns: [] }], ...where });
    }
    if (!MATCH_ATTRS.has(attr)) return cnm('bad-match', `unsupported Match criterion "${args[i]}"`, where.line);
    if (i + 1 >= args.length) return cnm('bad-match', `Match ${args[i]} has no value`, where.line);
    criteria.push({ attr, patterns: args[i + 1].split(',').filter(Boolean) });
    i += 2;
  }
  return ok({ criteria, ...where });
}

/** Parse one file's text into entries. `scope` is the Match in force where it was included. */
export function parseSshdText(input, { file = '<text>', scope = null } = {}) {
  return guard(() => {
    const decoded = decodeText(input);
    if (!decoded.ok) return decoded;
    const entries = [];
    let match = scope;
    const lines = normalizeNewlines(decoded.value).split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const line = i + 1;
      const toks = tokenizeLine(lines[i]);
      if (toks === null) return cnm('unterminated-quote', 'quoted argument is never closed', line);
      if (toks.length === 0) continue;
      let keyword = toks[0];
      let args = toks.slice(1);
      const eq = keyword.indexOf('=');
      if (eq > 0) { args = [keyword.slice(eq + 1), ...args].filter(Boolean); keyword = keyword.slice(0, eq); }
      else if (args[0]?.startsWith('=')) { args = [args[0].slice(1), ...args.slice(1)].filter(Boolean); }
      keyword = keyword.toLowerCase();
      if (keyword === 'match') {
        const m = parseMatch(args, { file, line });
        if (!m.ok) return m;
        match = m.value;
        entries.push({ keyword, args, file, line, match: null });
        continue;
      }
      if (args.length === 0) return cnm('missing-argument', `${toks[0]} has no value`, line);
      entries.push({ keyword, args, file, line, match });
    }
    return ok(entries);
  });
}

/* ---------------------------------------------------------------- loading */

function globToRegExp(glob) {
  let re = '';
  for (const c of glob) {
    if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export const nodeIo = {
  readFile: (p) => fs.readFileSync(p),
  /** Expand a glob whose wildcards are confined to the last path segment. */
  glob(pattern) {
    if (!/[*?]/.test(pattern)) return fs.existsSync(pattern) ? [pattern] : [];
    const dir = path.dirname(pattern);
    if (/[*?]/.test(dir)) throw new Error('wildcards in directory components are not supported');
    if (!fs.existsSync(dir)) return [];
    const re = globToRegExp(path.basename(pattern));
    return fs.readdirSync(dir).filter((n) => re.test(n)).sort().map((n) => path.join(dir, n));
  },
};

function load(file, scope, io, base, depth, stack, visited) {
  if (depth > MAX_INCLUDE_DEPTH) return cnm('include-too-deep', `Include nesting exceeds ${MAX_INCLUDE_DEPTH}`);
  if (stack.includes(file)) return cnm('include-cycle', `${file} includes itself`);
  let bytes;
  try { bytes = io.readFile(file); } catch (e) {
    return cnm('unreadable-file', `${file}: ${e.code ?? e.message}`);
  }
  const parsed = parseSshdText(bytes, { file, scope });
  if (!parsed.ok) return { ...parsed, detail: `${file}: ${parsed.detail ?? parsed.reason}` };
  visited.push(file);
  const out = [];
  for (const entry of parsed.value) {
    if (entry.keyword !== 'include') { out.push(entry); continue; }
    for (const pattern of entry.args) {
      const abs = path.isAbsolute(pattern) ? pattern : path.join(base, pattern);
      let files;
      try { files = io.glob(abs); } catch (e) { return cnm('bad-include', `${abs}: ${e.message}`, entry.line); }
      for (const f of [...files].sort()) {
        const sub = load(f, entry.match, io, base, depth + 1, [...stack, file], visited);
        if (!sub.ok) return sub;
        out.push(...sub.value);
      }
    }
  }
  return ok(out);
}

/**
 * Load a main sshd_config and every Include, in the order sshd reads them.
 * Relative Include patterns resolve against `baseDir` (default: the main file's directory).
 * `io` ({readFile, glob}) lets tests and non-filesystem callers supply content.
 */
export function loadSshdConfig(mainFile, { io = nodeIo, baseDir } = {}) {
  return guard(() => {
    const files = [];
    const entries = load(mainFile, null, io, baseDir ?? path.dirname(mainFile), 0, [], files);
    if (!entries.ok) return entries;
    return ok(entries.value, { files });
  });
}

/* ------------------------------------------------------------- evaluation */

function patternMatches(attr, pattern, value) {
  if (attr === 'address' || attr === 'localaddress') {
    if (pattern.includes('/')) {
      const net = parseCidr(pattern);
      const ip = parseIp(value);
      return net.ok && ip.ok && net.value.version === ip.value.version
        && ip.value.address >= net.value.network && ip.value.address <= net.value.last;
    }
  }
  const text = attr === 'host' ? String(value).toLowerCase() : String(value);
  return globToRegExp(attr === 'host' ? pattern.toLowerCase() : pattern).test(text);
}

function criterionResult(criterion, context) {
  if (criterion.attr === 'all') return true;
  const value = context[criterion.attr];
  if (value === undefined || value === null) return 'unknown';
  const values = Array.isArray(value) ? value : [value];
  let positive = false;
  for (const p of criterion.patterns) {
    const negated = p.startsWith('!');
    const hit = values.some((v) => patternMatches(criterion.attr, negated ? p.slice(1) : p, v));
    if (negated && hit) return false;
    if (!negated && hit) positive = true;
  }
  return positive;
}

/** true | false | 'unknown' for a Match scope under a connection context. */
export function matchApplies(match, context = {}) {
  if (match === null) return true;
  let unknown = false;
  for (const criterion of match.criteria) {
    const r = criterionResult(criterion, context);
    if (r === false) return false;
    if (r === 'unknown') unknown = true;
  }
  return unknown ? 'unknown' : true;
}

/**
 * Effective settings for a connection. context keys: user, group (string or array),
 * host, address, localaddress, localport, rdomain.
 * value: { values: { keyword: { args, file, line, scope } }, unresolved: [entry] }
 */
export function effectiveSshd(entries, context = {}, { accumulating = ACCUMULATING } = {}) {
  return guard(() => {
    if (!Array.isArray(entries)) return cnm('invalid-input', 'expected an entry array');
    const accumulate = new Set(accumulating);
    const global = dict();
    const scoped = dict();
    const unresolved = [];
    const put = (target, e, scope) => {
      if (accumulate.has(e.keyword)) {
        if (target[e.keyword]) target[e.keyword].args.push(...e.args);
        else target[e.keyword] = { args: [...e.args], file: e.file, line: e.line, scope };
      } else if (!target[e.keyword]) {
        target[e.keyword] = { args: [...e.args], file: e.file, line: e.line, scope };
      }
    };
    for (const e of entries) {
      if (e.keyword === 'match' || e.keyword === 'include') continue;
      if (e.match === null) { put(global, e, 'global'); continue; }
      const applies = matchApplies(e.match, context);
      if (applies === true) put(scoped, e, 'match');
      else if (applies === 'unknown') unresolved.push(e);
    }
    return ok(Object.assign(dict(), global, scoped), { unresolved });
  });
}

/** Convenience: the first value of a keyword in an effective result, or undefined. */
export function firstArg(effective, keyword) {
  return effective.value[keyword.toLowerCase()]?.args[0];
}
