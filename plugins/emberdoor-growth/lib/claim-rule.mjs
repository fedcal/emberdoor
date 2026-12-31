// Generated copy of plugins/emberdoor-marketing/lib/claim-rule.mjs: edit that file, then run node scripts/sync-claim-rule.mjs
/**
 * What needs a source before it is published (ROADMAP M181 and M25): a number, a percentage, a rating, a first
 * place, a name lent as proof, a quotation. English and Italian. The one rule of three readers:
 *
 *   figuresIn(text)   a post, a picture, the words beside a video: every figure, because all of it is offered
 *   proofIn(text)     one block of a page: only what is offered as proof, because a page has prices and hours too
 *   SIGNED            words in quotation marks with a name after them, on a page
 *   DRAFT_FIGURES, DRAFT_QUOTATION   what the hook asks about while a text is being written
 *
 * It reads words, not meaning: a number written out ("three times faster") is not seen, and a claim that is found
 * is not a false one. This file is owned by emberdoor-marketing. emberdoor-growth carries a copy made by
 * `node scripts/sync-claim-rule.mjs`, because a plugin is installed alone. Pure functions, no import.
 */

/* ------------------------------------------------------------------ every figure */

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

const EVERY_FIGURE = [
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

/** Every figure, vague quantity, first place, name lent as proof and attributed quotation: `[{ kind, fragment, at }]`, in order. */
export function figuresIn(text) {
  const found = [];
  for (const re of QUOTATIONS) {
    for (const m of text.matchAll(re)) found.push({ kind: 'quotation', fragment: m[0], at: m.index });
  }
  const rest = NOT_CLAIMS.reduce((s, re) => s.replace(re, blank), text);
  for (const [kind, re] of EVERY_FIGURE) {
    for (const m of rest.matchAll(re)) {
      const at = m.index;
      if (found.some((f) => at >= f.at && at < f.at + f.fragment.length)) continue;
      found.push({ kind, fragment: m[0].trim(), at });
    }
  }
  // A first place and a name lent as proof hold no figure: they are read with the rules of a page.
  for (const p of proofIn(text)) {
    if (!['ranking', 'endorsement'].includes(p.kind) || found.some((f) => p.from < f.at + f.fragment.length && f.at < p.to)) continue;
    found.push({ kind: p.kind, fragment: p.match, at: p.from });
  }
  return found.sort((a, b) => a.at - b.at);
}

/* ------------------------------------------------------------------ what a page offers as proof */

// Lexical patterns, not understanding. A number counts only when the words round it offer it as proof,
// so a price, a date, an opening hour, a telephone number or a version number is not one.
export const NUM = String.raw`(?<![\w.,/#-])\d{1,3}(?:[.,'\u00a0\u202f]\d{3})+|(?<![\w.,/#-])\d+(?:[.,]\d+)?`;
const COUNT = `(?:${NUM})(?:\\s?(?:k|K|M|mila|million|milioni|billion|miliardi))?\\s?\\+?`;
const NOUNS = 'customers?|clients?|users?|companies|businesses|teams?|developers?|downloads?|installs?|installations?|subscribers?|members?|students?|patients?|families|reviews?|projects?|orders?|stars|clienti|utenti|aziende|imprese|sviluppatori|installazioni|iscritti|abbonati|soci|studenti|pazienti|famiglie|recensioni|progetti|ordini';
const BETWEEN = String.raw`(?:(?:happy|satisfied|paying|active|loyal|new|more|of|di|delle|dei)\s+){0,2}`;
export const OFFER = /\b(discount|off|sale|vat|tax|interest|deposit|service charge|cotton|wool|fee|commission|sconto|sconti|iva|saldi|interessi|acconto|caparra|cotone|lana|offerta|commissione)\b/i;
const LIMIT = /(?:\bup to|\bfino a|\bmax(?:imum|imo)?|\bfor|\bper|\bincludes?|\binclude)\s*$/i;
// "Save 20% on your order" is an offer; "we save 20% of the time" is a claim.
const DEAL = /\b(?:save|risparmi(?:a|ate))\s+(?:il\s+)?\d+\s?%\s+(?:on|with|when|su|sul|sui|con)\b/i;
const CAPPED = /(?:\bup to|\bfino a)\s[^.;:!?]*$/i;
const INCLUDED = /^\s*(?:included|inclusi|per (?:month|year|seat)|al (?:mese|anno))/i;
const STARS_CONTEXT = /rated|rating|reviews?|stars?|recension|valutazion|voto|stelle|★/i;

// "RFC 3227 order" and "ISO 9001 projects" name a document, they count nothing.
const IDENTIFIER = /\b(?:RFC|ISO|IEC|CVE|EN|SC|art\.?|article|articolo|version|versione)[\s-]*$/i;

const magnitude = (number, text, at) => {
  const value = Number(number.replace(/[.,'\u00a0\u202f](?=\d{3})/g, '').replace(',', '.'));
  return value >= 100 || /\+|\d\s?(k|M)\b|mila|milion|billion|miliard/.test(number) || /(?:over|more than|oltre|più di)\s*$/i.test(text.slice(Math.max(0, at - 12), at));
};

// A first place or a name lent as proof is a claim when it is about what is offered. "We are not the number one tool",
// "our number one goal" and "a certificate trusted by Windows" are not.
const DENIED = /(?:\b(?:not|never|non|mai)|n['’]t)(?:\s+(?:yet|be|been|an?|the|your|our|un[oa]?|il|lo|la|ancora|essere|stat[oaie]|siamo|sono|è))*\s*$/iu;
const AIM = 'goal|aim|priority|problem|rule|question|mistake|worry|task|obiettivo|priorità|problema|regola|domanda|errore|preoccupazione|compito';
const AIM_BEFORE = new RegExp(`(?<![\\p{L}])(?:${AIM})\\s+$`, 'iu');
const AIM_AFTER = new RegExp(`^\\s+(?:${AIM})(?![\\p{L}])`, 'iu');
const OFFERED = 'app|application|tool|product|platform|plugin|service|software|framework|library|solution|system|company|team|partner|brand|agency|studio|applicazione|strumento|prodotto|piattaforma|servizio|libreria|soluzione|sistema|azienda|impresa|squadra|marchio|agenzia';
/** "A folder trusted by …", "un certificato scelto da …": any one thing of a kind, and not a word for what is offered. */
const OTHER_THING = new RegExp(`(?<![\\p{L}])(?:an?|any|every|each|un[oa]?|ogni|qualsiasi)\\s+(?!(?:[\\p{L}-]+\\s+)?(?:${OFFERED})\\s+$)[\\p{L}-]+(?:\\s+[\\p{L}-]+)?\\s+$|(?<![\\p{L}])un['’](?!(?:${OFFERED})\\s+$)[\\p{L}-]+\\s+$`, 'iu');
const notFirst = (m, text) => DENIED.test(text.slice(0, m.index)) || AIM_BEFORE.test(text.slice(0, m.index)) || AIM_AFTER.test(text.slice(m.index + m[0].length));
const notLent = (m, text) => DENIED.test(text.slice(0, m.index)) || OTHER_THING.test(text.slice(0, m.index));

/** Each rule: a pattern over one block, and a reason to let a match go. */
const PROOF = [
  {
    kind: 'number', what: 'a count of people or things',
    pattern: new RegExp(`(${COUNT})\\s+${BETWEEN}(?:${NOUNS})(?![\\p{L}])`, 'giu'),
    ignore: (m, text) => !magnitude(m[1], text, m.index) || IDENTIFIER.test(text.slice(0, m.index)) || LIMIT.test(text.slice(0, m.index)) || CAPPED.test(text.slice(0, m.index)) || INCLUDED.test(text.slice(m.index + m[0].length)),
  },
  {
    kind: 'number', what: 'years of experience',
    pattern: new RegExp(`(?:${NUM})\\s?\\+?\\s+(?:years?(?:\\s+of)?\\s+(?:experience|in business)|anni\\s+(?:di\\s+)?(?:esperienza|attività)|years['’]\\s+experience)`, 'giu'),
  },
  {
    kind: 'number', what: 'a result given as a share or a multiple',
    pattern: new RegExp(`(?:${NUM})\\s?(?:%|x(?![\\p{L}\\d])|×|\\s(?:times|volte))\\s+(?:(?:the|of|our|dei|delle|degli|dei nostri|di)\\s+)?(?:faster|slower|cheaper|quicker|more|less|fewer|better|higher|lower|increase|growth|reduction|satisfaction|satisfied|success|uptime|accuracy|(?:customers|clients|users|patients|students)|più|meno|in più|in meno|crescita|aumento|riduzione|soddisfatt[ioa]|successo|clienti|utenti|pazienti|studenti)(?![\\p{L}])`, 'giu'),
    ignore: (m, text) => OFFER.test(text),
  },
  {
    kind: 'number', what: 'a change given as a share',
    pattern: new RegExp(`(?:increas|reduc|boost|cut|improv|grew|raise|sav|aument|ridu|ridott|miglior|cresc|rispar)[\\p{L}]*\\s+(?:[\\p{L}]+\\s+){0,4}?(?:by\\s+|del\\s+|dell['’]|fino al\\s+)?(?:${NUM})\\s?%`, 'giu'),
    ignore: (m, text) => OFFER.test(text) || DEAL.test(text),
  },
  {
    kind: 'number', what: 'a satisfaction or reliability figure',
    pattern: new RegExp(`(?:satisfaction|success rate|uptime|accuracy|soddisfazione|tasso di successo)\\s*(?:of|:|del)?\\s*(?:${NUM})\\s?%`, 'giu'),
  },
  {
    kind: 'ranking', what: 'a first place',
    pattern: /(?:\b(?:the|il|la)\s+(?:#\s?1|n\.\s?°?\s?1)(?![\d.,])|#1\s+(?:for|choice|rated|ranked)\b|\b(?:number one|numero uno)\b)/gi,
    ignore: notFirst,
  },
  { kind: 'ranking', what: 'a first place', pattern: /#1\s+[Ii]n\s+(?=\p{Lu})/gu },
  { kind: 'rating', what: 'a score out of five', pattern: /(?<![\d/])[0-5](?:[.,]\d{1,2})?\s*(?:\/|out of|su)\s*5(?![\d/])/gi, ignore: (m, text) => !/[.,]\d/.test(m[0]) && !STARS_CONTEXT.test(text) },
  { kind: 'rating', what: 'a star score', pattern: /★{3,}|(?<!\d)[0-5][.,]\d\s?(?:-\s?)?(?:stars?|stelle|★)|\b(?:rated|valutat[oaie])\s+[0-5][.,]\d\b|(?<!\d)5[-\s](?:star|stelle)\s+(?:reviews?|ratings?|recensioni)|\brecensioni\s+a\s+5\s+stelle/gi },
  {
    kind: 'endorsement', what: 'a name lent as proof',
    pattern: /\b(?:[Tt]rusted|[Ll]oved) by (?=\p{Lu})[\p{L}\p{N}&.\- ]{2,40}|\b[Ss]celt[oaie] da (?=\p{Lu})[\p{L}\p{N}&.\- ]{2,40}/gu,
    ignore: notLent,
  },
];

/** What a page offers as proof: `[{ kind, what, match, from, to }]`. */
export function proofIn(text) {
  const found = [];
  for (const rule of PROOF) {
    for (const m of text.matchAll(rule.pattern)) {
      if (!rule.ignore?.(m, text)) found.push({ kind: rule.kind, what: rule.what, match: m[0].trim(), from: m.index, to: m.index + m[0].length });
    }
  }
  // One stretch of words is one claim, whichever rules read it.
  return found.sort((a, b) => a.from - b.from || b.to - a.to).filter((f, i, all) => !all.slice(0, i).some((g) => f.from < g.to && g.from < f.to));
}

export const SIGNED = /[“"«]([^“”"«»]{25,400})[”"»]\s*(?:—|–|--)\s*\p{Lu}[\p{L}.' -]{1,40}/gu;

/* ------------------------------------------------------------------ a draft being written */

export const DRAFT_FIGURES = [
  /\b\d{1,3}(?:\.\d{1,2})?\s?%/g,
  /\b\d{1,4}(?:\.\d{1,2})?x\b/gi,
  /[$€£]\s?\d[\d,.]{0,15}(?:\s?[kmb]\b)?/gi,
  /\b(?:over|more than|upwards of)?\s?\d[\d,.]{0,12}(?:\s?[km]\+?)?\s+(?:users?|customers?|downloads?|installs?|stars?|developers?|companies|teams?|subscribers?|sign-?ups?|readers?|clients?)\b/gi,
];
export const DRAFT_QUOTATION = /[“”"][^“”"\n]{20,240}[“”"]\s*[—–-]{1,2}\s*[A-Z][a-zA-Z.]/g;

// A first place or an absolute in a text being written, and the plain phrases that only look like one.
// Italian is read only where the word stands by what is being sold, in the singular: "l'unico modo per disdire" and
// "le migliori pratiche" are not claims.
function italianSuperlatives() {
  const thing = '(?:strumento|app|applicazione|prodotto|piattaforma|servizio|plugin|software|soluzione|framework|libreria|sistema)';
  const top = '(?:veloce|economic[oa]|semplice|sicur[oa]|affidabile|complet[oa]|avanzat[oa]|potente)';
  const article = "(?<!\\p{L})(?:il|lo|la|l['’])\\s*";
  const end = '(?!\\p{L})';
  return [
    new RegExp(`(?<!\\p{L})l['’]unic[oa]\\s+${thing}${end}`, 'giu'),
    new RegExp(`${article}(?:miglior[e]?\\s+${thing}|${thing}\\s+più\\s+${top})${end}`, 'giu'),
    // Plurals only about ourselves or the market: "le migliori pratiche" is not a claim.
    new RegExp(`(?<!\\p{L})(?:siamo\\s+(?:i|le)\\s+migliori|(?:i|le)\\s+(?:migliori|più\\s+(?:veloci|economic[ie]|semplici|sicur[ie]|affidabili|complet[ie]|avanzat[ie]|potenti))\\s+sul\\s+mercato)${end}`, 'giu'),
    new RegExp(`(?<!\\p{L})(?:il|la)\\s+(?:migliore\\s+sul\\s+mercato|più\\s+${top}\\s+(?:${thing}|da\\s+(?:usare|configurare|installare)|sul\\s+mercato))${end}`, 'giu'),
  ];
}
export const DRAFT_SUPERLATIVES = [
  /\b(?:the\s+)?(?:best|fastest|cheapest|easiest|simplest|most\s+(?:powerful|advanced|secure|reliable|complete))\b/gi,
  /\bthe\s+only\b/gi,
  /#1\b|\bnumber\s+one\b/gi,
  /\bworld[- ]?class\b|\bunbeatable\b|\bindustry[- ]leading\b|\bstate[- ]of[- ]the[- ]art\b/gi,
  /\bguaranteed\b|\bzero[- ]risk\b|\brisk[- ]free\b|\b100%\s+(?:safe|secure|reliable|accurate)\b/gi,
  /\bnever\s+fails\b|\balways\s+(?:works|wins|correct|safe|available|up)\b/gi,
  ...italianSuperlatives(),
];
export const BENIGN_SUPERLATIVE = /best[- ]effort|best practice|at best|best of|best[- ]case|guaranteed to fail|\bno\s+(?:ranking|comparison)\b/i;
// A negation counts only when it stands directly before the superlative, in the same sentence.
const NEGATED = /(?<!\p{L})(?:not(?:\s+the)?|non(?:\s+(?:è|sono|siamo|sarà|vuole\s+essere|pretende\s+di\s+essere))?)\s*$/iu;

/** True when the superlative found at `at` is a plain phrase or is denied by the words right before it. */
export function isBenignSuperlative(text, at, length) {
  if (BENIGN_SUPERLATIVE.test(text.slice(Math.max(0, at - 24), at + length + 24))) return true;
  return NEGATED.test(text.slice(Math.max(0, at - 40), at));
}
