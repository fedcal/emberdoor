/**
 * Does a finished work product claim an act that belongs to a profession? (ROADMAP M112, REQ-CONS-FIN-002)
 * Node standard library only. The phrases are those of data/reserved-acts.json, in English.
 *
 *   lintFiles(files, { root, doc })   { findings: [{ file, at, act, phrase }], unmeasured: [text] }
 *
 * A workpaper.v1 is read with the document it names. The words of its reviewer are left out when a named
 * person has reviewed the work, because they are that person's words: nowhere else is a phrase allowed.
 * What stands around a phrase is never returned: it is the private text of the user.
 */

import path from 'node:path';

import { readText, why } from './read-whole.mjs';
import { isObject } from './register-values.mjs';
import { claimsInFile, findClaims, loadActs } from './reserved-acts.mjs';
import { fingerprint, workpaperProblems } from './workpaper.mjs';

/** The commonest words of English, and those of four languages that are not English words too. */
const ENGLISH = new Set('the of and to is for that this with are be or not by on it as from was has have'.split(' '));
const OTHER = new Set('il lo gli di che è della del dei delle per sono non una un alla nel dal les des est et une pour dans sur pas el los las y una con para der die und das ist nicht mit den ein eine'.split(' '));
const ENOUGH = 5;

/** A few words with no common one among them: too short for the rule above, and still not read as English. */
const SHORT = 4;
const VOWELS = 0.6;

/**
 * Another language than English, where the phrases cannot be found: more common words of another one, or none of English
 * and a word of another, or mostly words that end in a vowel, as in Italian and Spanish ("Parere positivo sul bilancio").
 */
function notEnglish(text) {
  const words = text.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 1);
  const [en, other] = [ENGLISH, OTHER].map((set) => words.filter((w) => set.has(w)).length);
  if (other >= ENOUGH && other > en) return true;
  return !en && words.length >= SHORT && (other > 0 || words.filter((w) => /[aeioàèéìòù]$/.test(w)).length >= VOWELS * words.length);
}

/** What part of a text the phrases cannot be found in, in words, or null. A page may hold two languages. */
function unread(text) {
  if (notEnglish(text)) return 'is mostly not in English';
  let line = 1;
  for (const block of text.split(/(\n\s*\n)/)) {
    if (notEnglish(block)) return `is in part not in English (line ${line})`;
    line += block.split('\n').length - 1;
  }
  return null;
}

const pointer = (key) => String(key).replaceAll('~', '~0').replaceAll('/', '~1');

/** The words in reviewerStatement are the reviewer's own: a named person who has reviewed the work. */
const reviewed = (doc) => doc.professionalReview?.status === 'reviewed' && !workpaperProblems(doc).some((p) => p.startsWith('#/professionalReview'));

/** Every text of a JSON value with its place, without the words of a reviewer. */
function* texts(value, at = '#') {
  if (typeof value === 'string') yield { at, text: value };
  else if (Array.isArray(value)) for (const [i, v] of value.entries()) yield* texts(v, `${at}/${i}`);
  else if (isObject(value)) {
    const own = value.schema === 'workpaper.v1' && reviewed(value) ? { ...value, professionalReview: { ...value.professionalReview, reviewerStatement: null } } : value;
    for (const [k, v] of Object.entries(own)) yield* texts(v, `${at}/${pointer(k)}`);
  }
}

const workpapers = (value) => (Array.isArray(value) ? value : [value]).filter((d) => isObject(d) && d.schema === 'workpaper.v1');

export function lintFiles(files, { root, doc = loadActs() }) {
  const findings = [];
  const unmeasured = [];
  const seen = new Set();
  const lint = (file, name) => {
    if (seen.has(file)) return;
    seen.add(file);
    let text;
    try { text = readText(file); } catch (e) { unmeasured.push(`${name}: cannot be read as text (${why(e)})`); return; }
    if (!text.trim() || text.includes('\0')) { unmeasured.push(`${name}: ${text.trim() ? 'is not text' : 'is empty'}`); return; }
    const other = unread(text);
    if (other) unmeasured.push(`${name}: ${other}, and the phrases of the register are English`);
    const ext = path.extname(file).toLowerCase();
    if (ext !== '.json') {
      findings.push(...claimsInFile(text, ext, doc.acts).map((c) => ({ file: name, at: String(c.line), act: c.act, phrase: c.phrase })));
      return;
    }
    let value;
    try { value = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { unmeasured.push(`${name}: is not JSON`); return; }
    for (const t of texts(value)) findings.push(...findClaims(t.text, doc.acts).map((c) => ({ file: name, at: t.at, act: c.act, phrase: c.phrase })));
    for (const w of workpapers(value)) {
      const body = fingerprint(root, w.body);
      if (body.file) lint(body.file, String(w.body));
      else unmeasured.push(`${name}: its document ${String(w.body)} ${body.problem}`);
    }
  };
  for (const f of files) lint(path.resolve(f), f);
  return { findings, unmeasured };
}
