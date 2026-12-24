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
 *
 * ctx: { on, root, files }. `files: false` skips every question to the file system, which is how
 * the example rows of a description are checked.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { confineTarget } from './check-kinds.mjs';

export const DAY_MS = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const SHOW_MAX = 100;
// A model, or a role with no name behind it, is not a person who can answer for a decision.
const NOT_A_PERSON = /^(claude([ -](code|opus|sonnet|haiku|fable)\b.*)?|gpt\b.*|gemini|copilot|foundry(-.*)?|(the )?(ai|agent|assistant|bot|model|system|user|owner|maintainer|someone|tbd|todo|n\/a|unknown))$/i;

export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A value as it is printed: one line, no control character, bounded. */
export function show(v) {
  const s = JSON.stringify(v) ?? 'nothing';
  return s.length <= SHOW_MAX ? s : `${s.slice(0, SHOW_MAX - 1)}…`;
}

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

function pathProblems(v, ctx, rule) {
  if (typeof v !== 'string') return bad(`must be a path, got ${show(v)}`);
  if (!confineTarget(v)) return bad(`${show(v)} must be a path inside the project, relative to its root`);
  if (ctx.files === false) return [];
  const at = locate(v, ctx.root);
  return at.problem ? [{ rule, message: `${v} ${at.problem}` }] : [];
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
  try { bytes = fs.readFileSync(locate(v.path, ctx.root).file); } catch (e) {
    return [{ rule: 'evidence-missing', message: `${v.path} cannot be read as a file (${e.code})` }];
  }
  const now = crypto.createHash('sha256').update(bytes).digest('hex');
  return now === v.sha256.toLowerCase() ? [] : [{ rule: 'evidence-changed', message: `${v.path} changed after its fingerprint was recorded` }];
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

const TYPES = {
  text: (v, s) => {
    if (typeof v !== 'string') return bad(`must be text, got ${show(v)}`);
    return s.pattern && !new RegExp(`^(?:${s.pattern})$`, 'u').test(v) ? bad(`${show(v)} does not have the expected form`) : [];
  },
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
  person: (v) => {
    if (typeof v !== 'string') return bad(`must be the name of a person, got ${show(v)}`);
    return NOT_A_PERSON.test(v.trim()) ? [{ rule: 'not-a-person', message: `${show(v)} is not the name of a person` }] : [];
  },
  path: (v, s, c) => pathProblems(v, c, 'file-missing'),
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
  if (is === '=') return a === b;
  if (is === '!=') return a !== b;
  const [x, y] = typeof a === 'number' && typeof b === 'number' ? [a, b] : [instant(a), instant(b)];
  return x === null || y === null ? null : ORDER[is](x, y);
}
