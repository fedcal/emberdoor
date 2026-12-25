// Numbers, ratings, vague quantities and attributed quotations in an outbound text, and the
// claim row each one needs. English and Italian. It reads words, not meaning: a number written
// out ("three times faster") is not seen.
import fs from 'node:fs';
import path from 'node:path';
import { defect, isDay, unmeasured } from './report.mjs';

const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december|'
  + 'gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre';

// Spans that hold digits and are not claims. Each is blanked, keeping every position.
const NOT_CLAIMS = [
  /\bhttps?:\/\/\S+/giu,
  /(?<![@\w.-])(?:[a-z0-9-]+\.)+(?:com|org|net|dev|io|it|app|ai|eu)\/\S*/giu,
  /\b\d{4}-\d{2}-\d{2}\b/gu,
  new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th|°)?\\s+(?:${MONTHS})(?:\\s+\\d{4})?\\b`, 'giu'),
  new RegExp(`\\b(?:${MONTHS})\\s+(?:\\d{1,2}(?:st|nd|rd|th)?,?\\s+)?\\d{4}\\b`, 'giu'),
  new RegExp(`\\b(?:${MONTHS})\\s+\\d{1,2}(?:st|nd|rd|th)?\\b`, 'giu'),
  /\bv\d+(?:\.\d+)+\b/giu,
  // A version number; three-digit groups such as 1.000.000 are a number.
  /\b(?!\d{1,3}(?:\.\d{3})+\b)\d+\.\d+\.\d+\b/gu,
  /\b(?:version|versione)\s+\d+(?:\.\d+)*/giu,
  // A digit inside a name: Apache-2.0, ES2022, MP4, H.264, GPT-4.
  // Not a name: "No.1", "USD500", or a figure with a unit after it, as in "up-to-70%" and "sub-50ms".
  /\b(?!(?:no|usd|eur|gbp|chf)\.?\s?\d)[\p{L}]+[-.]?\d+(?:\.\d+)*(?![\d.]*\s?(?:%|ms\b|[x×](?![\p{L}])|per ?cent))[\p{L}]*\b/giu,
  /^[ \t]*\d{1,2}[.)](?=\s)/gmu,
  // A hashtag needs a letter: "#1" is a rank.
  /#(?=[\p{N}_]*\p{L})[\p{L}\p{N}_]+/gu,
];

const PATTERNS = [
  ['rating', /★{2,}|\b\d+(?:[.,]\d+)?\s?\/\s?(?:5|10)\b|\b\d+(?:[.,]\d+)?[ -](?:stars?|stelle)\b/giu],
  ['number', /(?:[$€£]\s?)?\d+(?:[.,’']\d+)*(?:\s?(?:%|per cento\b|percent\b|[x×](?![\p{L}])|[kKmM]\b|[€$£]))?/gu],
  ['vague quantity', /\b(?:thousands|millions|hundreds|dozens) of\b|\b(?:migliaia|milioni|centinaia|decine) di\b/giu],
];

const NAME = '\\p{Lu}[\\p{L}’\'.]+';
const QUOTE = '[«“"][^«»“”"\\n]{3,400}[»”"]';
const QUOTATIONS = [
  new RegExp(`${QUOTE}\\s*[—–―-]{1,2}\\s*${NAME}`, 'gu'),
  new RegExp(`(?:\\b(?:secondo|according to)\\s+${NAME}[^\\n«“"]{0,40}|\\b${NAME}\\s+(?:says|said|writes|wrote|dice|scrive|ha detto|ha scritto)\\b[^\\n«“"]{0,20})${QUOTE}`, 'gu'),
  new RegExp(`${QUOTE},?\\s+(?:says|said|writes|wrote|dice|scrive|ha detto|ha scritto|racconta)\\s+${NAME}`, 'gu'),
];

const blank = (s) => s.replace(/[^\n]/g, ' ');

/** [{ kind, fragment, at }] */
export function findClaims(text) {
  const found = [];
  for (const re of QUOTATIONS) {
    for (const m of text.matchAll(re)) found.push({ kind: 'quotation', fragment: m[0], at: m.index });
  }
  const rest = NOT_CLAIMS.reduce((s, re) => s.replace(re, blank), text);
  for (const [kind, re] of PATTERNS) {
    for (const m of rest.matchAll(re)) {
      const at = m.index;
      if (found.some((f) => at >= f.at && at < f.at + f.fragment.length)) continue;
      found.push({ kind, fragment: m[0].trim(), at });
    }
  }
  return found.sort((a, b) => a.at - b.at);
}

/** Is the finding inside an occurrence of the claim's own words? */
function covers(text, claim, found) {
  if (typeof claim.text !== 'string' || !claim.text) return false;
  for (let i = text.indexOf(claim.text); i !== -1; i = text.indexOf(claim.text, i + 1)) {
    if (found.at >= i && found.at + found.fragment.length <= i + claim.text.length) return true;
  }
  return false;
}

/** Each claim row needs words, a source that can be opened and the day it was read. */
export function checkClaimRows(report, claims, { dir, root, on }) {
  if (claims !== undefined && !Array.isArray(claims)) return unmeasured(report, 'claims', 'not a list');
  (claims ?? []).forEach((c, i) => {
    const where = `claims[${i}] ${JSON.stringify(c?.text ?? '')}`;
    const source = c?.source ?? {};
    if (!source.url && !source.path) return defect(report, where, 'no source: give source.url or source.path');
    if (source.url && !/^https?:\/\//i.test(source.url)) defect(report, where, 'source.url is not a web address');
    if (source.path && ![dir, root].some((base) => fs.existsSync(path.resolve(base, source.path)))) {
      defect(report, where, `source.path ${source.path} does not exist`);
    }
    if (!isDay(source.checkedOn) || source.checkedOn > on) defect(report, where, 'source.checkedOn is missing, not a day, or in the future');
    return undefined;
  });
  return undefined;
}

export function checkClaims(report, where, text, claims) {
  const rows = Array.isArray(claims) ? claims : [];
  for (const f of findClaims(text)) {
    if (rows.some((c) => covers(text, c, f))) continue;
    const line = text.slice(0, f.at).split('\n').length;
    defect(report, `${where}:${line}`, `${f.kind} ${JSON.stringify(f.fragment)} has no row in claims`);
  }
}
