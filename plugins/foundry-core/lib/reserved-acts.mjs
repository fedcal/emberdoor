/**
 * The acts Foundry never performs (ROADMAP M112), read from data/reserved-acts.json.
 * Node standard library only. The data file is the only place where a phrase or a notice is written.
 *
 *   loadActs(file)            { acts, protectedTitles } ; throws when the file cannot be used.
 *   actProblems(doc, on)      why a register of acts cannot be used, or has gone stale.
 *   actIds()                  every act id.
 *   noticesFor(ids)           the notice of each act, without repeats.
 *   findClaims(text, acts)    [{ line, act, phrase, excerpt }]: phrases, never a judgement.
 *   stampNotices(text, ids)   the text with the missing notices at the top. Running it twice adds nothing.
 */

import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { isDate, isFilled, isObject, isPast } from './register-values.mjs';

export const ACTS_FILE = fileURLToPath(new URL('../data/reserved-acts.json', import.meta.url));
const ID = /^[a-z]+(-[a-z]+)*$/;
const EXCERPT = 160;

export function actProblems(doc, on) {
  if (!isObject(doc) || doc.schema !== 'reserved-acts.v1' || !Array.isArray(doc.acts) || !doc.acts.length) return ['must be a reserved-acts.v1 object with acts'];
  const out = [];
  const seen = new Set();
  for (const a of doc.acts) {
    const at = `act ${JSON.stringify(a?.id)}`;
    if (!isObject(a) || !ID.test(a.id ?? '')) { out.push(`${at}: id must be kebab-case`); continue; }
    if (seen.has(a.id)) out.push(`${at}: is listed twice`);
    seen.add(a.id);
    for (const k of ['act', 'profession', 'notice']) if (typeof a[k] !== 'string' || !a[k].trim()) out.push(`${at}: ${k} is missing`);
    if (a.jurisdiction !== null && !/^[A-Z]{2}$/.test(a.jurisdiction ?? '')) out.push(`${at}: jurisdiction must be a country code, or null for a classification of our own`);
    for (const k of ['mayPrepare', 'mustNeverClaim']) if (!Array.isArray(a[k]) || !a[k].every(isFilled)) out.push(`${at}: ${k} must be a list`);
    if (Array.isArray(a.mustNeverClaim) && !a.mustNeverClaim.length) out.push(`${at}: mustNeverClaim is empty`);
    if (!Array.isArray(a.sources) || !a.sources.length) { out.push(`${at}: has no source`); continue; }
    for (const s of a.sources) {
      if (!isFilled(s.title) || (!isFilled(s.url) && !isFilled(s.path))) out.push(`${at}: a source needs a title and a url or a path`);
      if (!isDate(s.checkedOn)) out.push(`${at}: a source has no checkedOn date`);
      if (s.expires !== undefined && !isDate(s.expires)) out.push(`${at}: expires must be a day`);
      else if (isPast(s.expires, on)) out.push(`${at}: its source expired on ${s.expires}`);
      if (a.jurisdiction !== null && !(isFilled(s.url) && isFilled(s.quoted))) out.push(`${at}: a statement about one country needs a web page and the words it says`);
    }
  }
  if (!Array.isArray(doc.protectedTitles) || !doc.protectedTitles.length) out.push('protectedTitles must list the words no agent may be named after');
  return out;
}

export function loadActs(file = ACTS_FILE) {
  const doc = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (!isObject(doc) || !Array.isArray(doc.acts) || !doc.acts.length) throw new Error(`${file} lists no act`);
  return doc;
}

export const actIds = () => loadActs().acts.map((a) => a.id);

export function noticesFor(ids = []) {
  if (!ids?.length) return [];
  const { acts } = loadActs();
  return [...new Set(ids.map((id) => {
    const act = acts.find((a) => a.id === id);
    if (!act) throw new Error(`"${id}" is not a reserved act`);
    return act.notice;
  }))];
}

/** Case, line breaks, repeated spaces and typographic quotes do not hide a phrase. */
const flat = (s) => s.normalize('NFKC').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\s*_]+/g, ' ');

/** The text as one flat string, with the source line of every character of it. */
function flatten(text) {
  let out = '';
  const lines = [];
  text.replace(/\r\n?/g, '\n').split('\n').forEach((raw, i) => {
    // Quote and list marks at the start of a line are layout, not words.
    const piece = flat(`${raw.replace(/^\s*(>\s*|[-+]\s+|#+\s+)*/, '')} `);
    for (const ch of piece) {
      if (ch === ' ' && (out === '' || out.endsWith(' '))) continue;
      out += ch;
      for (let k = 0; k < ch.length; k += 1) lines.push(i + 1);
    }
  });
  return { out, lines };
}

const wordChar = /[\p{L}\p{N}]/u;

export function findClaims(text, acts = loadActs().acts) {
  const { out, lines } = flatten(text);
  const raw = text.replace(/\r\n?/g, '\n').split('\n');
  // Our own notices say "not legal advice" and the like: they are the opposite of a claim.
  const ours = acts.map((a) => flat(a.notice));
  const quiet = [];
  for (const n of ours) for (let at = out.indexOf(n); at >= 0; at = out.indexOf(n, at + 1)) quiet.push([at, at + n.length]);
  const hits = [];
  for (const a of acts) {
    for (const phrase of a.mustNeverClaim) {
      const p = flat(phrase).trim();
      for (let at = out.indexOf(p); at >= 0; at = out.indexOf(p, at + 1)) {
        const end = at + p.length;
        if (wordChar.test(out[at - 1] ?? '') || wordChar.test(out[end] ?? '') || quiet.some(([x, y]) => at >= x && end <= y)) continue;
        hits.push({ line: lines[at], act: a.id, phrase, excerpt: raw[lines[at] - 1].trim().slice(0, EXCERPT) });
      }
    }
  }
  return hits.sort((x, y) => x.line - y.line || x.act.localeCompare(y.act));
}

export function stampNotices(text, ids) {
  const have = flatten(text).out;
  const missing = noticesFor(ids).filter((n) => !have.includes(flat(n)));
  if (!missing.length) return text;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const block = missing.map((n) => `> **Notice.** ${n}${eol}`).join(`>${eol}`) + eol;
  // Front matter must stay the first thing in the file.
  const head = /^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n)+/.exec(text)?.[0] ?? (text.startsWith('\uFEFF') ? '\uFEFF' : '');
  return head + block + text.slice(head.length);
}
