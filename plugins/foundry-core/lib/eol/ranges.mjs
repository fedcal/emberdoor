/**
 * Versions and version ranges, reduced to the lowest version they admit. Node standard library only.
 *
 *   parsePin(text)              one version: [24, 3, 0], a release-train name ("Hoxton"), or null.
 *   lowestOf(text, grammar)     { version, spans } or { problem }. Grammars: npm (also Dart, Poetry and
 *                               Composer) and pep440. `spans` is every alternative as { version, uppers }.
 *   admits(spans, line)         whether some version of a release line, [3, 14], lies inside the range.
 *
 * A range is judged by its lowest version because that is what the project says it accepts. A range with no
 * lower bound accepts everything ever released, so it says nothing that can be judged.
 */

import { compareVersions } from './lifecycle.mjs';

const MAX_RANGE = 256;
const NO_LOWER = 'the range has no lower bound';
const UNREADABLE = 'this is not a version or a range it can read';

export function parsePin(text) {
  const t = text.trim();
  if (t.length > MAX_RANGE) return null;
  const m = /^[vV=]?(\d{1,4}(?:\.\d{1,9}){0,3})(?=$|[-+_.\sA-Za-z])/.exec(t);
  if (m) return m[1].split('.').map(Number);
  return /^([A-Z][a-z]{2,20})(?=$|\.)/.exec(t)?.[1] ?? null;
}

const bump = (v) => [...v.slice(0, -1), v.at(-1) + 1];
/** True when `upper` leaves nothing at or above `lower`. */
const below = (lower, { version, inclusive }) => (inclusive
  ? compareVersions(lower.slice(0, version.length), version) > 0
  : compareVersions(lower, version) >= 0);

const NPM_TOKEN = /^(>=|<=|>|<|={1,3}|\^|~>?|)v?(\d{1,9}|[xX*])(?:\.(\d{1,9}|[xX*]))?(?:\.(\d{1,9}|[xX*]))?(?:\.\d{1,9})?(?:[-+][\w.+-]{1,100})?$/;

/** Where ^, ~, a partial version and an exact one stop. A caret keeps the first part that is not zero. */
function upperOf(operator, version) {
  if (operator === '^') {
    const first = version.findIndex((n) => n !== 0);
    return { version: bump(version.slice(0, first === -1 ? version.length : first + 1)), inclusive: false };
  }
  if (operator.startsWith('~')) return { version: bump(version.slice(0, Math.min(2, version.length))), inclusive: false };
  return version.length === 3 ? { version, inclusive: true } : { version: bump(version), inclusive: false };
}

function npmToken(token) {
  const m = NPM_TOKEN.exec(token);
  if (!m) return null;
  const parts = [m[2], m[3], m[4]];
  const stop = parts.findIndex((p) => p === undefined || /[xX*]/.test(p));
  const version = parts.slice(0, stop === -1 ? 3 : stop).map(Number);
  if (!version.length) return {};
  if (m[1] === '<' || m[1] === '<=') return { upper: { version, inclusive: m[1] === '<=' } };
  if (m[1] === '>' || m[1] === '>=') return { lower: m[1] === '>' ? bump(version) : version };
  return { lower: version, upper: upperOf(m[1], version) };
}

function pepToken(token) {
  const m = /^(~=|={2,3}|!=|<=|>=|<|>)\s*v?(\d{1,9}(?:\.\d{1,9}){0,3})(\.\*)?(?:[-+.]?[a-z][\w.+-]{0,60})?$/.exec(token.trim());
  if (!m) return null;
  const version = m[2].split('.').map(Number);
  if (m[1] === '!=') return m[3] ? { excluded: version } : {};
  if (m[1] === '<' || m[1] === '<=') return { upper: { version, inclusive: m[1] === '<=' } };
  return { lower: version }; // ">3.10" still admits 3.10.1, so the line stays
}

function lowestOfAll(tokens) {
  if (tokens.some((t) => t === null)) return { problem: UNREADABLE };
  const lowers = tokens.flatMap((t) => (t.lower ? [t.lower] : []));
  if (!lowers.length) return { problem: NO_LOWER };
  let version = [...lowers].sort(compareVersions).at(-1);
  const excluded = tokens.flatMap((t) => (t.excluded ? [t.excluded] : [])).sort(compareVersions);
  for (const x of excluded) if (compareVersions([...version, 0, 0].slice(0, x.length), x) === 0) version = bump(x);
  const uppers = tokens.flatMap((t) => (t.upper ? [t.upper] : []));
  if (uppers.some((u) => below(version, u))) return { problem: 'no version satisfies the range' };
  return { version, spans: [{ version, uppers }] };
}

function npmAlternative(text) {
  const hyphen = /^(\S{1,100}) {1,5}- {1,5}(\S{1,100})$/.exec(text.trim());
  const flat = hyphen ? `>=${hyphen[1]} <=${hyphen[2]}` : text.replace(/([<>=~^]) +/g, '$1');
  const tokens = flat.split(/[\s,]+/).filter(Boolean);
  return tokens.length ? lowestOfAll(tokens.map(npmToken)) : { problem: NO_LOWER };
}

export function lowestOf(text, grammar) {
  if (text.length > MAX_RANGE) return { problem: 'the range is too long to be one' };
  if (grammar === 'pep440') return lowestOfAll(text.split(',').filter((t) => t.trim()).map(pepToken));
  if (/^\s*(any|latest)?\s*$/.test(text)) return { problem: NO_LOWER };
  const found = text.split('||').map(npmAlternative);
  const open = found.find((f) => f.problem && !f.problem.startsWith('no version'));
  if (open) return open;
  const spans = found.flatMap((f) => f.spans ?? []);
  return spans.length ? { version: spans.map((s) => s.version).sort(compareVersions)[0], spans } : found[0];
}

export const admits = (spans, line) => spans.some(({ version, uppers }) => (
  compareVersions([...line, Infinity, Infinity], version) >= 0 && !uppers.some((u) => below(line, u))));
