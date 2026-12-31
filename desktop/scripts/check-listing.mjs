#!/usr/bin/env node
// check-listing (ROADMAP M178): are the texts of a store entry fit to send?
//
//   node desktop/scripts/check-listing.mjs [--listing <listing.json>] [--limits <limits.json>] [--on <YYYY-MM-DD>]
//
// The listing is { "entries": { "<store>": { "en": {field: text | [text]}, "it": {...} } } }; a language block
// may hold "sources": { "<field>": ["https://..."] }. The limits, with the page each was read on and the day,
// are desktop/store/limits.json.
// Exit 0 every text passed, 1 a fault, 2 not measured: no listing, a file it cannot read, a store with no
// limits, or a limit read more than 90 days ago. A fault beside something not measured is 1.
//
// What it cannot see: whether a source says what the text says, a claim made with no number and none of the
// words listed below, a placeholder written some other way, and a program dismissed without a listed negation.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const STORE = path.join(HERE, '..', 'store');
const LANGUAGES = ['en', 'it'];
const MAX_AGE_DAYS = 90;
const PLACEHOLDER = /\b(TODO|TBD|FIXME|XXX|lorem ipsum|to be (?:confirmed|defined|written)|da (?:completare|confermare|definire|scrivere))\b|\b(?:insert|inserisci|inserire)\b[^.\n]{0,40}\b(?:here|qui)\b|%[sd]\b|\{[^}\n]*\}|<[^>\n]*>|\[[^\]\n]*\]/i;
// "first" and "only" are claims after an article ("the only window"), not in "First, open a project".
const CLAIM = /\d|(?<![\p{L}])(best|fastest|faster|cheapest|easiest|most|leading|better|award[- ]winning|number one|trusted by|thousands|millions|guarantee[sd]?|migliore|migliori|veloce|unico|unica|più|garantisc\p{L}*|garantit\p{L}|migliaia|milioni|numero uno|premiat\p{L})(?![\p{L}])|(?<![\p{L}])(?:the|il|la|lo)\s+(only|first|primo|prima|sol[oa])(?![\p{L}])/iu;
const NEGATION = /(?<![\p{L}])(no need|not need|do not|don't|does not|without|non serv\p{L}*|non richied\p{L}*|non (?:è|sono) necessar\p{L}*|senza)(?![\p{L}])/iu;
const SHOWN = 60;

const option = (name, fallback) => { const at = process.argv.indexOf(name); return at === -1 ? fallback : process.argv[at + 1] ?? ''; };
const length = (text) => [...text].length;
const listOf = (v) => (Array.isArray(v) ? v : [v]);
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isPage = (s) => { try { const u = new URL(String(s)); return u.protocol === 'https:' && u.hostname.includes('.'); } catch { return false; } };

/** Faults and unknowns of one language block of one store. */
function checkBlock(at, block, spec, programs, out) {
  const { sources = {}, ...fields } = block;
  for (const [name, rule] of Object.entries(spec)) {
    if (rule.required && fields[name] === undefined) out.faults.push(`${at}.${name}: is missing`);
  }
  for (const [name, value] of Object.entries(fields)) {
    const rule = spec[name];
    if (!rule) { out.unknown.push(`${at}.${name}: no limit is recorded for this field`); continue; }
    const texts = listOf(value);
    if (!texts.every((t) => typeof t === 'string' && t.trim())) { out.faults.push(`${at}.${name}: is empty or not text`); continue; }
    if (Array.isArray(value) !== (rule.items !== undefined)) { out.faults.push(`${at}.${name}: must be ${rule.items ? 'a list' : 'one text'}`); continue; }
    if (rule.items !== undefined && texts.length > rule.items) out.faults.push(`${at}.${name}: ${texts.length} items, at most ${rule.items}`);
    for (const text of texts) {
      const n = length(text);
      if (n > rule.max) out.faults.push(`${at}.${name}: ${n} characters, at most ${rule.max}`);
      if (n < (rule.min ?? 0)) out.faults.push(`${at}.${name}: ${n} characters, at least ${rule.min}`);
      const hole = PLACEHOLDER.exec(text);
      if (hole) out.faults.push(`${at}.${name}: placeholder "${hole[0].slice(0, SHOWN)}"`);
      const sourced = Array.isArray(sources[name]) && sources[name].length > 0 && sources[name].every(isPage);
      // The version written after a program's name is not a number used as a claim.
      const plain = programs.reduce((t, p) => t.replace(new RegExp(`(${escaped(p)})\\s+v?\\d+(?:\\.\\d+)*`, 'gi'), '$1'), text);
      const claim = CLAIM.exec(plain);
      if (claim && !sourced) out.faults.push(`${at}.${name}: "${claim[0]}" is a claim with no source`);
    }
  }
  const opening = typeof fields.description === 'string' ? fields.description.split(/\n\s*\n/)[0] : '';
  // A program counts as named only in a sentence that does not say it is not needed.
  const said = opening.split(/(?<=[.!?])\s+/).filter((sentence) => !NEGATION.test(sentence)).join(' ').toLowerCase();
  const absent = programs.filter((p) => !said.includes(p.toLowerCase()));
  if (opening && absent.length) out.faults.push(`${at}.description: its first paragraph does not name ${absent.join(', ')}`);
}

function check(listing, limits, today) {
  const out = { faults: [], unknown: [], texts: 0 };
  const entries = Object.entries(listing?.entries ?? {});
  if (!entries.length) out.unknown.push('the listing holds no entry');
  for (const [store, languages] of entries) {
    const known = limits.stores?.[store];
    if (!known) { out.unknown.push(`${store}: no limits are recorded for this store`); continue; }
    const age = (Date.parse(today) - Date.parse(known.readOn)) / 86_400_000;
    if (!(age >= 0 && age <= MAX_AGE_DAYS)) out.unknown.push(`${store}: the limits were read on ${known.readOn}, more than ${MAX_AGE_DAYS} days before ${today}: read ${known.source} again`);
    for (const other of Object.keys(languages ?? {}).filter((l) => !LANGUAGES.includes(l))) {
      out.unknown.push(`${store}.${other}: this check reads only ${LANGUAGES.join(' and ')}`);
    }
    for (const language of LANGUAGES) {
      const block = languages?.[language];
      if (!block) { out.faults.push(`${store}.${language}: the entry has no text in this language`); continue; }
      out.texts += 1;
      checkBlock(`${store}.${language}`, block, known.fields, limits.programs, out);
    }
  }
  return out;
}

function main() {
  const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
  const today = option('--on', new Date().toISOString().slice(0, 10));
  let result;
  try {
    result = check(read(option('--listing', path.join(STORE, 'listing.json'))), read(option('--limits', path.join(STORE, 'limits.json'))), today);
  } catch (err) {
    process.stderr.write(`check-listing: not measured: ${err.code === 'ENOENT' ? `${err.path} does not exist` : err.message}\n`);
    return 2;
  }
  for (const line of result.faults) process.stdout.write(`fault: ${line}\n`);
  for (const line of result.unknown) process.stdout.write(`not measured: ${line}\n`);
  const code = result.faults.length ? 1 : result.unknown.length ? 2 : 0;
  process.stdout.write(`check-listing: ${result.texts} entry texts read, ${result.faults.length} faults, ${result.unknown.length} not measured\n`);
  return code;
}

process.exitCode = main();
