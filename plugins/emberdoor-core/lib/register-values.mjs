/**
 * The values a register row may hold (register.1): field types, dates, conditions and comparisons.
 * Node standard library only. lib/registers.mjs calls these; the format is documented on the site
 * under reference/registers.
 *
 *   valueProblems(spec, value, ctx)   [{ rule, message }] for one filled field.
 *   isFilled(value)                   what "empty" means everywhere in the engine.
 *   matches(when, row, on)            a condition against a row. An absent condition matches.
 *   instant(value)                    milliseconds for a date or a time, or null.
 *   normal(value, spec)               a comparable form: people ignore case and outer spaces.
 *   clean, brief, show, printJson     a value as it may be printed.
 *   agentSlug(name)                   the form in which ctx.agents holds the names of agents.
 *
 * ctx: { on, root, files, agents }. `files: false` skips every question to the file system, which is
 * how the example rows of a description are checked. A problem with `unmeasured: true` says that
 * the value could not be judged, which is not the same as wrong.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { confineTarget } from './check-kinds.mjs';
import { PRODUCT_NAMES } from './names.mjs';
import { clean, cut } from './printable.mjs';
import { readBytes, why } from './read-whole.mjs';

export { clean };

export const DAY_MS = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const SHOW_MAX = 100;
const PATTERN_VALUE_MAX = 200;
const PATTERN_MS = 250;
// A model, or a role with no name behind it, is not a person who can answer for a decision. "Claude
// Monet" is a person; "Claude 5", "an agent" and "the user" are not.
const NOT_A_PERSON = new RegExp(`^(${[
  'claude([ -](code|opus|sonnet|haiku|fable|mythos|ai|agent|assistant|desktop|\\d).*)?',
  '(opus|sonnet|haiku|fable|mythos|gemini|copilot|codex|cursor|llama|mistral)([ -]?\\d.*)?', '(chat)?gpt.*',
  ...PRODUCT_NAMES.map((name) => `${name}([-:].*)?`), 'general-purpose',
  "((an?|the|my|your|our|this) )?(ai|llm|(ai |coding |sub)?agent|assistant|bot|model|system|user|owner|maintainer|human|person|someone|somebody|anyone|nobody|me|tbd|todo|n\\/a|none|unknown)",
].join('|')})$`, 'i');
const LETTERS = /\p{L}.*\p{L}/u;

export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Text as it is printed, bounded. */
export const brief = (v) => cut(clean(v), 2 * SHOW_MAX);
/** A value as it is printed: one line, no control character, bounded. */
export const show = (v) => cut(clean(JSON.stringify(v) ?? 'nothing'), SHOW_MAX);
/** JSON for a program that a person may also look at: the same characters, written as \u escapes. */
export const printJson = (v) => JSON.stringify(v, null, 2).replace(/[^\n]/gu, (c) => (/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(c)
  ? Array.from({ length: c.length }, (_, i) => `\\u${c.charCodeAt(i).toString(16).padStart(4, '0')}`).join('') : c));

export function isFilled(v) {
  if (v === undefined || v === null) return false;
  if (typeof v === 'string') return v.trim() !== '';
  if (Array.isArray(v)) return v.length > 0;
  return isObject(v) ? Object.keys(v).length > 0 : true;
}

export function isDate(v) {
  if (typeof v !== 'string' || !DATE.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}

export function instant(v) {
  if (isDate(v)) return Date.parse(`${v}T00:00:00Z`);
  if (typeof v !== 'string' || !TIME.test(v) || !isDate(v.slice(0, 10))) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
}

/** Before the day of the check. That day itself is not past. */
export const isPast = (v, on) => { const t = instant(v); return t !== null && t < instant(on); };
const isFuture = (v, on) => { const t = instant(v); return t !== null && t >= instant(on) + DAY_MS; };

/** Where a project path leads: { file } when it exists inside the root, else { problem }. */
function locate(raw, root) {
  const rel = confineTarget(raw);
  if (!rel) return { problem: 'must be a path inside the project, relative to its root' };
  const file = path.join(root, ...rel.split('/'));
  try {
    const real = fs.realpathSync(file);
    const base = fs.realpathSync(root);
    if (real !== base && !real.startsWith(base + path.sep)) return { problem: 'leads outside the project' };
    return { file: real };
  } catch {
    return { missing: true, problem: 'is not in the project' };
  }
}

const isLink = (v) => {
  if (typeof v !== 'string' || !/^https?:\/\//i.test(v)) return false;
  try { return Boolean(new URL(v).hostname); } catch { return false; }
};

const bad = (message) => [{ rule: 'wrong-value', message }];

function pathProblems(v, ctx, rule, file = false) {
  if (typeof v !== 'string') return bad(`must be a path, got ${show(v)}`);
  if (!confineTarget(v)) return bad(`${show(v)} must be a path inside the project, relative to its root`);
  if (ctx.files === false) return [];
  const at = locate(v, ctx.root);
  if (at.problem) return [{ rule, message: `${clean(v)} ${at.problem}` }];
  return file ? fileProblems(v, at.file, rule) : [];
}

/** A field that asks for a file asks for one somebody can read and that holds something. */
function fileProblems(v, file, rule) {
  const stat = fs.statSync(file);
  if (!stat.isFile()) return [{ rule, message: `${clean(v)} is not a file` }];
  if (!stat.size) return [{ rule, message: `${clean(v)} is empty` }];
  try { fs.accessSync(file, fs.constants.R_OK); } catch (e) {
    return [{ rule, message: `${clean(v)} cannot be read (${why(e)})`, unmeasured: true }];
  }
  return [];
}

/**
 * Do two project paths lead to the same thing? However they are written, through a link, or as a copy
 * with the same bytes: a report given twice under two names is one report. null when the bytes could
 * not be compared. Without a root nothing is asked of the file system.
 */
export function samePath(a, b, root) {
  const written = (raw) => confineTarget(raw) ?? raw;
  if (written(a) === written(b)) return true;
  const [x, y] = root ? [a, b].map((raw) => locate(raw, root).file) : [];
  if (!x || !y) return false;
  if (x === y) return true;
  try { return readBytes(x).equals(readBytes(y)); } catch { return null; }
}

function evidenceProblems(v, ctx) {
  if (typeof v === 'string') return isLink(v) ? [] : pathProblems(v, ctx, 'evidence-missing');
  if (!isObject(v)) return bad(`must be a project path, a link, or an object, got ${show(v)}`);
  const keys = Object.keys(v).sort().join();
  if (keys === 'command,on,output') {
    if (!isFilled(v.command) || !isFilled(v.output)) return bad('a command needs its output');
    if (!isDate(v.on)) return bad(`"on" must be the day the command ran, as YYYY-MM-DD, got ${show(v.on)}`);
    return isFuture(v.on, ctx.on) ? bad(`the command cannot have run on ${v.on}, which is in the future`) : [];
  }
  if (keys !== 'path' && keys !== 'path,sha256') return bad('must hold path and sha256, or command, output and on');
  const found = pathProblems(v.path, ctx, 'evidence-missing');
  if (found.length || v.sha256 === undefined) return found;
  if (!/^[0-9a-f]{64}$/i.test(v.sha256)) return bad('sha256 must be 64 hexadecimal characters');
  if (ctx.files === false) return [];
  let bytes;
  try { bytes = readBytes(locate(v.path, ctx.root).file); } catch (e) {
    return [{ rule: 'evidence-missing', message: `${clean(v.path)} cannot be read as a file (${why(e)})` }];
  }
  const now = crypto.createHash('sha256').update(bytes).digest('hex');
  return now === v.sha256.toLowerCase() ? [] : [{ rule: 'evidence-changed', message: `${clean(v.path)} changed after its fingerprint was recorded` }];
}

function sourceProblems(v, ctx) {
  if (!isObject(v)) return bad(`must be an object with title, url or path, and checkedOn, got ${show(v)}`);
  const extra = Object.keys(v).filter((k) => !['title', 'url', 'path', 'checkedOn', 'expires'].includes(k));
  const out = extra.length ? bad(`does not know ${extra.map(show).join(', ')}`) : [];
  if (!isFilled(v.title)) out.push(...bad('needs a title'));
  if ((v.url === undefined) === (v.path === undefined)) out.push(...bad('needs a url or a path, and only one of them'));
  else if (v.url !== undefined && !isLink(v.url)) out.push(...bad(`url must be a web address, got ${show(v.url)}`));
  else if (v.path !== undefined) out.push(...pathProblems(v.path, ctx, 'evidence-missing'));
  if (!isDate(v.checkedOn)) out.push({ rule: 'source-undated', message: 'needs checkedOn, the day somebody read it, as YYYY-MM-DD' });
  else if (isFuture(v.checkedOn, ctx.on)) out.push({ rule: 'source-undated', message: `checkedOn ${v.checkedOn} is in the future` });
  if (v.expires !== undefined && !isDate(v.expires)) out.push(...bad(`expires must be YYYY-MM-DD, got ${show(v.expires)}`));
  else if (isPast(v.expires, ctx.on)) out.push({ rule: 'source-expired', message: `the source expired on ${v.expires}: read it again` });
  return out;
}

function moment(v, spec, ctx, ok, shape) {
  if (!ok) return bad(`must be ${shape}, got ${show(v)}`);
  return spec.notFuture && isFuture(v, ctx.on) ? bad(`${v} is in the future`) : [];
}

const box = vm.createContext(Object.create(null));
const scripts = new Map();
/** true, false, or null when the pattern took too long: a repeat inside a repeat can run for hours. */
function fitsPattern(pattern, v) {
  if (!scripts.has(pattern)) scripts.set(pattern, new vm.Script(`new RegExp(${JSON.stringify(`^(?:${pattern})$`)}, 'u').test(v)`));
  box.v = v;
  try { return scripts.get(pattern).runInContext(box, { timeout: PATTERN_MS }); } catch (e) {
    if (e.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') return null;
    throw e;
  }
}

function textProblems(v, s) {
  if (typeof v !== 'string') return bad(`must be text, got ${show(v)}`);
  if (!s.pattern) return [];
  if (v.length > PATTERN_VALUE_MAX) return bad(`${show(v)} is longer than ${PATTERN_VALUE_MAX} characters, and must have the form ${s.pattern}`);
  const fits = fitsPattern(s.pattern, v);
  if (fits === null) return [{ rule: 'wrong-value', message: `the form of ${show(v)} took too long to check`, unmeasured: true }];
  return fits ? [] : bad(`${show(v)} does not have the expected form`);
}

/** The spellings of a name that would hide an agent: capitals, spaces, a plugin in front. */
export const agentSlug = (s) => s.normalize('NFKC').toLowerCase().trim().split(':').at(-1).replace(/[\s_.-]+/g, '-');

function personProblems(v, agents) {
  if (typeof v !== 'string') return bad(`must be the name of a person, got ${show(v)}`);
  const name = v.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const problem = (what) => [{ rule: 'not-a-person', message: `${show(v)} is ${what}` }];
  if (agents?.has(agentSlug(name))) return problem('the name of an agent');
  return NOT_A_PERSON.test(name) || !LETTERS.test(name) ? problem('not the name of a person') : [];
}

const TYPES = {
  text: textProblems,
  number: (v, s) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return bad(`must be a number, got ${show(v)}`);
    if (s.whole && !Number.isInteger(v)) return bad(`must be a whole number, got ${v}`);
    if (s.min !== undefined && v < s.min) return bad(`must be at least ${s.min}, got ${v}`);
    return s.max !== undefined && v > s.max ? bad(`must be at most ${s.max}, got ${v}`) : [];
  },
  boolean: (v) => (typeof v === 'boolean' ? [] : bad(`must be true or false, got ${show(v)}`)),
  date: (v, s, c) => moment(v, s, c, isDate(v), 'a real day as YYYY-MM-DD'),
  time: (v, s, c) => moment(v, s, c, instant(v) !== null && !isDate(v), 'a date and time with a zone, such as 2026-12-24T09:00:00Z'),
  choice: (v, s) => (s.values.includes(v) ? [] : bad(`must be one of ${s.values.join(', ')}, got ${show(v)}`)),
  person: (v, s, c) => personProblems(v, c.agents),
  path: (v, s, c) => pathProblems(v, c, 'file-missing', s.file),
  link: (v) => (isLink(v) ? [] : bad(`must be a web address, got ${show(v)}`)),
  evidence: (v, s, c) => evidenceProblems(v, c),
  source: (v, s, c) => sourceProblems(v, c),
  ref: (v) => (typeof v === 'string' ? [] : bad(`must be the id of a row, got ${show(v)}`)),
  list: (v, s, c) => {
    if (!Array.isArray(v)) return bad(`must be a list, got ${show(v)}`);
    if (s.min !== undefined && v.length < s.min) return bad(`needs at least ${s.min}, got ${v.length}`);
    if (s.max !== undefined && v.length > s.max) return bad(`takes at most ${s.max}, got ${v.length}`);
    return v.flatMap((item) => (isFilled(item) ? valueProblems(s.of, item, c) : bad('has an empty entry')));
  },
};
export const TYPE_NAMES = Object.freeze(Object.keys(TYPES));

export const valueProblems = (spec, value, ctx) => TYPES[spec.type](value, spec, ctx);

/** A form two equal values share. Two spellings of one name must not pass as two people. */
export function normal(v, spec) {
  if (typeof v !== 'string') return v;
  const s = v.normalize('NFC').trim().replace(/\s+/g, ' ');
  return spec?.type === 'person' ? s.toLowerCase() : s;
}

const same = (a, b) => normal(a) === normal(b);

function test(want, value, on) {
  if (Array.isArray(want)) return want.some((w) => same(w, value));
  if (!isObject(want)) return same(want, value);
  if ('not' in want) return ![].concat(want.not).some((w) => same(w, value));
  if ('filled' in want) return isFilled(value) === want.filled;
  return isPast(value, on) === want.past;
}

export const matches = (when, row, on) => Object.entries(when ?? {}).every(([field, want]) => test(want, row[field], on));

const ORDER = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b };
export const COMPARISONS = Object.freeze(['=', '!=', ...Object.keys(ORDER)]);

/** true or false, or null when the two sides cannot be ordered. Dates and times compare as moments. */
export function compare(a, is, b) {
  const [x, y] = typeof a === 'number' && typeof b === 'number' ? [a, b] : [instant(a), instant(b)];
  if (is === '=' || is === '!=') return (x !== null && y !== null ? x === y : a === b) === (is === '=');
  return x === null || y === null ? null : ORDER[is](x, y);
}
