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

/** Words above which a text is a page and no longer a note. */
const LONG = 60;
/** English words that end like Italian and Spanish ones, and the endings only English has. */
const PLAIN = new Set(('data schema media area via info no so also who quota criteria idea agenda pro video photo audio radio zero ratio portfolio api ai ui two go do logo demo memo '
  + 'code price size name note file table page type sale source service invoice issue scope purpose response role rule time title line article finance database income three five one more before where due able expense revenue release change reference see').split(' '));
const ENDING = /(?:ate|i[sz]e|ive|ure|age|[ae]nce|[abdgpt]le|ee|ue)$/;

/**
 * Another language than English, where the phrases cannot be found: more common words of another one, or none of English
 * and a word of another, or words that mostly end as in Italian and Spanish ("Parere positivo"). Names are left out: a
 * word with a capital counts only at the start. A single word says nothing of its language, so it is not read as English.
 * In a long text (`strict`) a heading of a few odd words is common, so both signs have to be there.
 */
function notEnglish(text, strict = false) {
  const words = text.split(/[^\p{L}]+/u).filter(Boolean);
  const small = words.map((w) => w.toLowerCase());
  const [en, other] = [ENGLISH, OTHER].map((set) => small.filter((w) => set.has(w)).length);
  if (other >= ENOUGH && other > en) return true;
  const plain = small.filter((w, i) => w.length > 1 && (i === 0 || w === words[i]));
  if (en || !plain.length || (plain.length < 2 && !other)) return false;
  const strange = plain.filter((w) => /[aeio\u00e0\u00e8\u00e9\u00ec\u00f2\u00f9]$/.test(w) && !PLAIN.has(w) && !ENDING.test(w));
  // An "e" alone at the end is English as well ("close checklist"): there every word has to end so.
  const sure = strange.filter((w) => !w.endsWith('e')).length;
  const looks = sure * 2 >= plain.length || (sure > 0 && strange.length * 3 >= plain.length * 2);
  return strict ? other > 0 && looks : other > 0 || looks || strange.length === plain.length;
}

/** What part of a text the phrases cannot be found in, in words, or null. A page may hold two languages. */
function unread(text) {
  const count = (text.match(/\p{L}{2,}/gu) ?? []).length;
  if (notEnglish(text)) return 'is mostly not in English';
  if (count === 1) return 'is one word, so its language is not known';
  let line = 1;
  for (const block of text.split(/(\n\s*\n)/)) {
    if ([block, ...block.split(/(?<=[.!?:])\s+|\n/)].some((part) => notEnglish(part, count > LONG))) return `is in part not in English (line ${line})`;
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
