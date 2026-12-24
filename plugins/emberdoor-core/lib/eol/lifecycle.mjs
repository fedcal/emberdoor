/**
 * The dated support table, data/stack-lifecycle.json, and the one question it answers:
 * is this version still supported, and until when? Node standard library only.
 *
 *   loadLifecycle(file?)        read and validate; { ok, data } or { ok: false, reason }.
 *   lifecycleProblems(data)     every rule of format 1 the data breaks; an empty array means valid.
 *   judge(data, id, version, { today, soonDays })   one verdict for one version.
 *
 * A verdict's `status`:
 *   supported          the source lists it as supported; `end` is the published date, or null when none is.
 *   ends-soon          supported, and the published end is at most `soonDays` away.
 *   ended              the source says it no longer gets fixes, or its published end has passed.
 *   below-minimum      a store or tool refuses it (entries of type "floor").
 *   could-not-measure  anything else, with the reason. It is never folded into `supported`.
 *
 * Dates are kept as the vendor published them. A month ("2027-10") is not turned into a day: during that
 * month the answer is could-not-measure. A lower bound ("at least September 2033") is `notBefore`, and
 * once it has passed the answer is could-not-measure too, because nobody said support ended.
 */

import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const DEFAULT_SNAPSHOT = fileURLToPath(new URL('../../data/stack-lifecycle.json', import.meta.url));
export const KIND = 'emberdoor.stack-lifecycle';
export const FORMAT_VERSION = 1;

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const LINE = /^(\d{1,4}(\.\d{1,4}){0,2}|[A-Z][a-z]{2,20})$/;
const URL_OK = /^https:\/\/[^\s"'<>`\\]{4,300}$/;
const STATES = ['supported', 'ended', 'planned'];
const DAY_MS = 86_400_000;

export const isDay = (v) => typeof v === 'string' && DAY.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const isDate = (v) => isDay(v) || (typeof v === 'string' && MONTH.test(v));
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/* ---------------------------------------------------------------- format */

const PRODUCT_KEYS = new Set(['name', 'type', 'means', 'source', 'alsoRead', 'retrieved', 'expires', 'endDates', 'rule', 'unlisted', 'newest', 'note', 'lines', 'floors']);
const LINE_KEYS = new Set(['line', 'state', 'phase', 'codename', 'released', 'end', 'endBy', 'notBefore', 'paidEnd', 'source', 'retrieved']);
const FLOOR_KEYS = new Set(['min', 'since', 'applies']);
const text = (v, max = 600) => typeof v === 'string' && v.trim() !== '' && v.length <= max && !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/.test(v);
/** Words a vendor's page supplied: no link, mention or markup can be written with these characters. */
const words = (v) => text(v, 200) && /^[A-Za-z0-9 ,.-]+$/.test(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const unknownKeys = (o, allowed, at) => Object.keys(o).filter((k) => !allowed.has(k)).map((k) => `${at}: unknown key "${k}"`);

function lineProblems(l, at, seen) {
  if (!isObject(l)) return [`${at}: a line must be an object`];
  const out = unknownKeys(l, LINE_KEYS, at);
  if (!LINE.test(l.line ?? '')) return [...out, `${at}: "line" is not a version line`];
  const here = `${at} line ${l.line}`;
  if (seen.has(l.line)) out.push(`${here}: listed twice`);
  seen.add(l.line);
  if (!STATES.includes(l.state)) out.push(`${here}: "state" must be one of ${STATES.join(', ')}`);
  for (const k of ['released', 'end', 'notBefore', 'paidEnd']) {
    if (own(l, k) && !(k === 'end' && l[k] === null) && !isDate(l[k])) out.push(`${here}: "${k}" must be YYYY-MM-DD or YYYY-MM`);
  }
  if (!own(l, 'end')) out.push(`${here}: "end" is required, null when the vendor publishes none`);
  if (l.end && l.notBefore) out.push(`${here}: "end" and "notBefore" exclude each other`);
  for (const k of ['phase', 'codename', 'endBy']) if (own(l, k) && !words(l[k])) out.push(`${here}: "${k}" must be plain words`);
  if (own(l, 'source') !== own(l, 'retrieved')) out.push(`${here}: "source" and "retrieved" go together`);
  if (own(l, 'source') && !URL_OK.test(l.source)) out.push(`${here}: "source" must be an https address`);
  if (own(l, 'retrieved') && !isDay(l.retrieved)) out.push(`${here}: "retrieved" must be YYYY-MM-DD`);
  return out;
}

function floorProblems(f, at) {
  if (!isObject(f)) return [`${at}: a floor must be an object`];
  const out = unknownKeys(f, FLOOR_KEYS, at);
  if (!/^\d{1,4}(\.\d{1,4})?$/.test(f.min ?? '')) out.push(`${at}: "min" must be a version number`);
  if (!own(f, 'since') || (f.since !== null && !isDay(f.since))) out.push(`${at}: "since" must be YYYY-MM-DD, or null when none is published`);
  if (!words(f.applies)) out.push(`${at}: "applies" must say what the minimum applies to`);
  return out;
}

function productProblems(id, p) {
  if (!isObject(p)) return [`${id}: must be an object`];
  const out = unknownKeys(p, PRODUCT_KEYS, id);
  for (const k of ['name', 'means', 'rule']) if (!text(p[k])) out.push(`${id}: "${k}" is required`);
  if (own(p, 'note') && !text(p.note)) out.push(`${id}: "note" must be plain text`);
  if (!URL_OK.test(p.source ?? '')) out.push(`${id}: "source" must be an https address`);
  if (own(p, 'alsoRead') && !(Array.isArray(p.alsoRead) && p.alsoRead.every((u) => URL_OK.test(u)))) out.push(`${id}: "alsoRead" must list https addresses`);
  for (const k of ['retrieved', 'expires']) if (!isDay(p[k])) out.push(`${id}: "${k}" must be YYYY-MM-DD`);
  if (isDay(p.retrieved) && isDay(p.expires) && p.expires <= p.retrieved) out.push(`${id}: "expires" must be after "retrieved"`);
  if (own(p, 'newest') && !/^\d{1,4}(\.\d{1,4})?$/.test(p.newest)) out.push(`${id}: "newest" must be a version number`);
  if (p.type === 'floor') {
    if (!Array.isArray(p.floors) || p.floors.length === 0) return [...out, `${id}: "floors" must be a non-empty array`];
    return [...out, ...p.floors.flatMap((f, i) => floorProblems(f, `${id} floor ${i + 1}`))];
  }
  if (p.type !== 'support') return [...out, `${id}: "type" must be support or floor`];
  if (!['published', 'some', 'none'].includes(p.endDates)) out.push(`${id}: "endDates" must be published, some or none`);
  if (!['ended', 'unknown'].includes(p.unlisted)) out.push(`${id}: "unlisted" must be ended or unknown`);
  if (!Array.isArray(p.lines) || p.lines.length === 0) return [...out, `${id}: "lines" must be a non-empty array`];
  const seen = new Set();
  return [...out, ...p.lines.flatMap((l) => lineProblems(l, id, seen))];
}

export function lifecycleProblems(data) {
  if (!isObject(data)) return ['the snapshot must be a JSON object'];
  const out = [];
  if (data.kind !== KIND) out.push(`"kind" must be ${KIND}`);
  if (data.formatVersion !== FORMAT_VERSION) return [...out, `"formatVersion" must be ${FORMAT_VERSION}; this reader knows no other`];
  for (const k of ['soonDays', 'validDays']) if (!Number.isInteger(data[k]) || data[k] < 1 || data[k] > 1000) out.push(`"${k}" must be a whole number of days`);
  if (!isObject(data.products) || Object.keys(data.products).length === 0) return [...out, '"products" must be a non-empty object'];
  return [...out, ...Object.entries(data.products).flatMap(([id, p]) => productProblems(id, p))];
}

export function loadLifecycle(file = DEFAULT_SNAPSHOT) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch (e) { return { ok: false, reason: `the support snapshot cannot be read (${e.code ?? 'error'})` }; }
  let data;
  try { data = JSON.parse(raw.replace(/^\ufeff/, '')); } catch { return { ok: false, reason: 'the support snapshot is not valid JSON' }; }
  const problems = lifecycleProblems(data);
  return problems.length ? { ok: false, reason: `the support snapshot is not valid: ${problems.slice(0, 3).join('; ')}` } : { ok: true, data };
}

/* --------------------------------------------------------------- judging */

/** Numeric, component by component; a missing component counts as 0. */
export function compareVersions(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

const numbers = (line) => (/^\d/.test(line) ? line.split('.').map(Number) : null);

/** True when the product is tracked by minor line (Go 1.27), so a bare major names no line. */
export function needsMinor(product) {
  return product.type === 'support' && product.lines.some((l) => l.state === 'supported' && l.line.includes('.'));
}

function findLine(product, version) {
  if (typeof version === 'string') return product.lines.find((l) => l.line.toLowerCase() === version.toLowerCase()) ?? null;
  const [major, minor = 0] = version;
  return product.lines.find((l) => l.line === `${major}.${minor}`) ?? product.lines.find((l) => l.line === String(major)) ?? null;
}

function monthName(date) {
  return new Date(`${date}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** 'before' | 'after' | 'during' (a month with no day, and today is in it). */
function position(today, end) {
  if (isDay(end)) return today > end ? 'after' : 'before';
  const month = today.slice(0, 7);
  if (month === end) return 'during';
  return month > end ? 'after' : 'before';
}

function judgeFloor(product, version, { today, soonDays, stale }) {
  const verdict = (status, extra) => ({ status, line: version.join('.'), end: null, ...extra });
  const unmet = product.floors.filter((f) => compareVersions(version, numbers(f.min)) < 0);
  const inForce = unmet.filter((f) => f.since === null || f.since <= today);
  if (inForce.length) {
    return verdict('below-minimum', { detail: inForce.map((f) => `the minimum is ${f.min}${f.since ? ` since ${f.since}` : ''}, ${f.applies}`).join('; ') });
  }
  if (stale) return verdict('could-not-measure', { detail: stale });
  if (product.newest && compareVersions(version.slice(0, product.newest.split('.').length), numbers(product.newest)) > 0) {
    return verdict('could-not-measure', { detail: `newer than ${product.newest}, the newest the source listed` });
  }
  const next = unmet.map((f) => f.since).sort()[0];
  const detail = `meets the minimum, ${product.floors[0].min}`;
  if (!next) return verdict('supported', { detail: `${detail}; no later minimum is published` });
  return { ...verdict(daysBetween(today, next) <= soonDays ? 'ends-soon' : 'supported', { detail: `refused from ${next}` }), end: next };
}

function judgeDated(line, { today, soonDays, read }) {
  if (line.notBefore) {
    if (position(today, line.notBefore) === 'before') return { status: 'supported', end: null, notBefore: line.notBefore, detail: `supported until at least ${line.notBefore}; no end date is published` };
    return { status: 'could-not-measure', end: null, detail: `the vendor promised support until at least ${line.notBefore}, which is no longer ahead, and published no end date` };
  }
  if (!line.end) return { status: 'supported', end: null, detail: `supported${line.phase ? ` (${line.phase})` : ''} when the source was read, ${read}; the vendor publishes no end date, and a newer release can change this` };
  const where = position(today, line.end);
  if (where === 'after') return { status: 'ended', end: line.end, detail: `support ended ${line.end}` };
  if (where === 'during') return { status: 'could-not-measure', end: line.end, detail: `support ends in ${monthName(line.end)} and the vendor names no day` };
  const left = daysBetween(today, isDay(line.end) ? line.end : `${line.end}-01`);
  return left <= soonDays
    ? { status: 'ends-soon', end: line.end, detail: `supported until ${line.end}, ${left} days away` }
    : { status: 'supported', end: line.end, detail: `supported until ${line.end}` };
}

function judgeLine(product, line, opts) {
  if (line.state === 'ended') {
    return { status: 'ended', end: line.end, detail: line.end ? `support ended ${line.end}${line.endBy ? `, ${line.endBy}` : ''}` : 'no longer supported; the vendor publishes no end date' };
  }
  if (opts.stale && line.end && position(opts.today, line.end) === 'after') {
    return { status: 'ended', end: line.end, detail: `support was to end on ${line.end}, as read on ${opts.read}; that reading has expired, so an extension published since would not show here` };
  }
  if (opts.stale) return { status: 'could-not-measure', end: line.end, detail: opts.stale };
  if (line.state === 'planned') {
    if (!line.released || position(opts.today, line.released) !== 'after') return { status: 'could-not-measure', end: line.end, detail: `not released yet${line.released ? `; planned for ${line.released}` : ''}` };
    if (!line.end) return { status: 'could-not-measure', end: null, detail: `was only planned when the source was read, for ${line.released}` };
  }
  return judgeDated(line, opts);
}

function judgeUnlisted(product, version, stale) {
  const listed = product.lines.map((l) => numbers(l.line)).filter(Boolean).sort(compareVersions);
  // A line above the newest one listed, or above the newest of its own major, may be a later release.
  const newest = listed.filter((l) => l[0] === version[0]).at(-1) ?? listed.at(-1);
  if (newest && typeof version !== 'string' && compareVersions(version.slice(0, newest.length), newest) > 0) {
    return { status: 'could-not-measure', end: null, detail: `newer than ${newest.join('.')}, the newest line the source listed` };
  }
  if (product.unlisted === 'ended' && typeof version !== 'string') return { status: 'ended', end: null, detail: 'no longer supported; the source lists only newer lines and gives no date' };
  return { status: 'could-not-measure', end: null, detail: stale ?? 'the source makes no statement about this version' };
}

/**
 * @param version an array of numbers ([3, 10]) or a release-train name ("Hoxton").
 * @returns { product, name, status, line, end, detail, means, rule, source, retrieved, expires }
 */
export function judge(data, id, version, { today, soonDays = data.soonDays }) {
  const product = own(data.products, id) ? data.products[id] : null;
  if (!product) return { product: id, name: id, status: 'could-not-measure', line: null, end: null, detail: 'the support snapshot has no entry for it' };
  const about = { product: id, name: product.name, means: product.means, rule: product.rule, source: product.source, retrieved: product.retrieved, expires: product.expires };
  if (today < product.retrieved) {
    return { ...about, status: 'could-not-measure', line: null, end: null, detail: `the date asked about, ${today}, is before the source was read, ${product.retrieved}` };
  }
  const stale = today > product.expires ? `the snapshot of this source expired on ${product.expires}; it was read on ${product.retrieved}` : null;
  const opts = { today, soonDays, stale, read: product.retrieved };
  if (product.type === 'floor') return { ...about, ...judgeFloor(product, version, opts), ...(product.note ? { note: product.note } : {}) };
  const line = findLine(product, version);
  const verdict = line ? judgeLine(product, line, opts) : judgeUnlisted(product, version, stale);
  const from = line?.source ? { source: line.source, retrieved: line.retrieved } : {};
  const extra = line?.paidEnd ? { paidEnd: line.paidEnd } : {};
  return { ...about, line: line?.line ?? null, ...verdict, ...extra, ...from };
}
