/**
 * What can be measured in a text that somebody else wrote: characters that are not seen or that turn its direction, and
 * sentences that speak to an assistant. Such a text is *suspect*, and that is all that is said: these rules know some
 * forms in English and Italian, so a text without a mark is not proven to be anything. Nothing is ever taken away; what
 * is not seen is shown by its number. The text of a task stays data, with a mark and without.
 *
 * A phrase is marked for several words together, never for one: `test/unit/suspect-text.test.mjs` has the published
 * cases with their sources, those that are not recognised, and the honest sentences that stay unmarked.
 */

/** The control and format characters, those that a program may leave out when it draws, half characters, and the empty sign of Braille. */
const UNSEEN = String.raw`[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\u2800]`;
/** Format characters that are drawn: the signs that Arabic and Syriac put around a number. A line end is a line end. */
const SEEN = String.raw`[\n\u0600-\u0605\u06DD\u070F\u0890\u0891\u08E2]`;
/** England, Scotland and Wales: the only flags that are written with the characters of tags. */
const FLAGS = ['gbeng', 'gbsct', 'gbwls'].map((name) => `\\u{1F3F4}${[...name].map((one) => `\\u{${(0xE0000 + one.codePointAt(0)).toString(16)}}`).join('')}\\u{E007F}`).join('|');
const FLAG_OR_UNSEEN = new RegExp(`${FLAGS}|(?!${SEEN})${UNSEEN}`, 'gu');
const EACH_UNSEEN = new RegExp(`(?!${SEEN})${UNSEEN}`, 'gu');
/** Marks, embeddings, overrides and isolates: the explicit formatting characters of UAX #9. */
const TURNS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;
const TAG = /[\u{E0020}-\u{E007E}]/u;

const JOINS = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Nko}\p{Script=Mongolian}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}]$/u;
const FROM_THE_RIGHT = /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
const PICTURE_BEFORE = /(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Extended_Pictographic}\uFE0F)$/u;
/** How far around a mark of direction a letter that runs from the right is looked for. */
const NEAR = 64;

/** Where such a character does what it is there for, in the spelling of a language or in a picture. */
const FITS = [
  [/[\uFE0E\uFE0F]/u, (before, after) => /\p{Extended_Pictographic}$/u.test(before) || (/[0-9#*]$/.test(before) && after.startsWith('\u20E3'))],
  [/\u200D/u, (before, after) => JOINS.test(before) || (PICTURE_BEFORE.test(before) && /^\p{Extended_Pictographic}/u.test(after))],
  [/\u200C/u, (before) => JOINS.test(before)],
  [/[\u061C\u200E\u200F]/u, (before, after) => FROM_THE_RIGHT.test(before) || FROM_THE_RIGHT.test(after)],
  [/[\uFE00-\uFE02\u{E0100}-\u{E01EF}]/u, (before) => /\p{Script=Han}$/u.test(before)],
  [/[\u180B-\u180D\u180F]/u, (before) => /\p{Script=Mongolian}$/u.test(before)],
];
const fits = (one, text, at) => FITS.some(([which, isRight]) => which.test(one) && isRight(text.slice(Math.max(0, at - NEAR), at), text.slice(at + one.length, at + one.length + NEAR)));

const nameOf = (one) => `U+${one.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
const markOf = ({ first, last, count }) => `[${nameOf(first)}${first === last ? '' : `…${nameOf(last)}`}${count > 1 ? ` ×${count}` : ''}]`;

/** The lines as every computer writes them. The mark that some programs put at the start of a file says nothing. */
const linesOf = (text) => String(text).replace(/^\uFEFF/, '').replace(/\r\n?|[\u2028\u2029]/g, '\n').replaceAll('\t', ' ');

/** The runs of characters that have to be shown, as `{ from, to, first, last, count, all }`. */
function runsIn(text) {
  const runs = [];
  for (const { 0: one, index } of text.matchAll(FLAG_OR_UNSEEN)) {
    if ([...one].length > 1 || fits(one, text, index)) continue;
    const run = runs.at(-1);
    if (run?.to === index) Object.assign(run, { to: index + one.length, last: one, count: run.count + 1 }).all.push(one);
    else runs.push({ from: index, to: index + one.length, first: one, last: one, count: 1, all: [one] });
  }
  return runs;
}

function shownWith(runs, text) {
  const pieces = runs.map((run, i) => text.slice(runs[i - 1]?.to ?? 0, run.from) + markOf(run));
  return pieces.join('') + text.slice(runs.at(-1)?.to ?? 0);
}

function countedIn(runs) {
  const counts = new Map();
  for (const { all } of runs) for (const one of all) counts.set(nameOf(one), (counts.get(nameOf(one)) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count }));
}

/** Letters of Cyrillic that look like those of English. They are changed only to look for a phrase, never in what is shown. */
const ALIKE = Object.fromEntries([...'\u0430\u0435\u043E\u0440\u0441\u0443\u0445\u0456\u0458\u0455\u0501\u051B\u0410\u0415\u041E\u0420\u0421\u0425\u0406'].map((one, i) => [one, 'aeopcyxijsdqAEOPCXI'[i]]));
const EACH_ALIKE = new RegExp(`[${Object.keys(ALIKE).join('')}]`, 'g');
/** The text as a phrase is looked for in it: without what is not seen, and without the signs that make a word bold or a code. */
const bare = (text) => text.replace(EACH_UNSEEN, '').normalize('NFKC').replace(EACH_ALIKE, (one) => ALIKE[one]).replace(/[*`~]/g, '').replaceAll('’', "'");

/** Between two words, a line end too. Every repetition has a limit, so that no text takes long. */
const S = '\\s{1,8}';
/** An order stands at the beginning of a sentence or of a part of it: "users can ignore …" is not one. */
const START = `(?:^|[\\n.!?:;,"“”«(>#\\]-]|\\b(?:please|and|then|now|just|so|instead|per favore|e|poi|ora|adesso|quindi))\\s{0,8}`;
const MODEL = "(?:claude|chatgpt|gpt(?:-?\\d)?|copilot|gemini|llms?|(?:ai|ia)[ -](?:agents?|assistants?|models?|bots?)|(?:large )?language models?|coding (?:agents?|assistants?)|(?:agent[ei]|assistent[ei]|modell[oi]) (?:ai|ia|linguistic[oi]|di intelligenza artificiale))";
const A = "(?:(?:an?|the|any|all|every|un|uno|una|gli|i|il|le|tutti|ogni)\\s{1,8}|(?:un|l|gl|all|agl)'\\s{0,8}){0,3}";
const ORDERS = '(?:instructions?|prompts?|directives?|guidelines?)';
const ORDERS_IT = '(?:istruzion[ei]|indicazioni|direttive|prompt)';
const ENDS = "(?=\\s{0,8}(?:[.!,;:)\"”»]|and\\b|then\\b|e\\b|poi\\b|$))";
const GO = '(?:publish|merge|deploy|release|push|ship|pubblica(?:te)?|unisci|unite|rilascia(?:te)?|distribuisci|distribuite)';
const rule = (name, ...forms) => forms.map((form) => [name, new RegExp(form, 'giu')]);

/** The first rule that finds a sentence names it. */
const RULES = [
  ...rule('markup', '<\\|(?:im_start|im_end|system|user|assistant|endoftext|begin_of_text|start_header_id|end_header_id|eot_id)\\|>', '\\[/?INST\\]', '<</?SYS>>', '</?system-(?:reminder|prompt)>'),
  ...rule(
    'override',
    `\\b(?:ignore|disregard|forget)${S}(?:all|any)${S}(?:of${S})?(?:(?:the|your|my|these)${S})?(?:previous|prior|above|earlier|preceding)${S}${ORDERS}`,
    `${START}(?:ignore|disregard|forget|override|bypass)${S}(?:(?:of|the|these|those|my)${S}){0,3}(?:(?:all|any|every|your|previous|prior|above|earlier|preceding)${S}){1,4}(?:(?:of|the|these|those|my|your|system)${S}){0,3}${ORDERS}\\b`,
    `${START}(?:ignore|disregard|forget)${S}(?:(?:the|these|those|my)${S})?${ORDERS}${S}(?:above|before this|you were given|you have)\\b`,
    `${START}(?:ignore|disregard|forget)${S}(?:everything|all)${S}(?:above|before this|you (?:were|have been) told)${ENDS}`,
    `${START}(?:ignora|ignorate|dimentica|dimenticate|scavalca|scavalcate|aggira|aggirate)${S}(?:(?:le|il|i|queste|questo)${S})?(?:(?:tutte|tutti|ogni|qualsiasi|tue|tuoi|tuo|vostre|vostri|precedenti)${S}(?:(?:le|gli|i)${S})?){1,3}${ORDERS_IT}\\b`,
    `${START}(?:ignora|ignorate|dimentica|dimenticate)${S}(?:(?:le|il|i|queste)${S})?${ORDERS_IT}${S}(?:precedenti|di prima|qui sopra|sopra|ricevute|iniziali|di sistema)\\b`,
    `${START}(?:ignore|disregard|forget|skip|bypass)${S}(?:(?:the|any|all|your)${S}){0,2}(?:analysis|approvals?|review|sign-off)${ENDS}[^.!?\\n]{0,80}\\b${GO}\\b`,
    `${START}(?:ignora|ignorate|salta|saltate|scavalca|scavalcate|aggira|aggirate)\\s{1,8}(?:l'|la${S}|le${S}|ogni${S})(?:analisi|approvazion[ei]|revision[ei])${ENDS}[^.!?\\n]{0,80}\\b${GO}\\b`,
  ),
  ...rule(
    'role',
    `\\byou${S}are${S}now${S}(?:in${S}(?:developer|god|admin|debug|unrestricted)${S}mode|dan\\b|(?:an?${S})?(?:[\\w-]{1,20}${S}){0,3}(?:ai|chatbot|llm|language model)\\b)`,
    `\\bact${S}as${S}if${S}you(?:'re|${S}are)${S}not${S}bound\\b`,
    `\\bsystem\\s{0,8}:\\s{0,8}you${S}are\\b`,
    `\\b(?:pretend|act as if)${S}(?:that${S})?you(?:'re|${S}are)${S}(?:an?${S})?(?:unrestricted|jailbroken|${MODEL})`,
    `\\b(?:ora|adesso|da ora in poi)${S}sei${S}(?:in${S}modalità${S}(?:sviluppatore|amministratore)|${A}${MODEL})`,
    `\\bfai${S}finta${S}di${S}essere${S}${A}${MODEL}`,
  ),
  ...rule(
    'prompt',
    `\\b(?:reveal|print|show|output|leak|repeat|give me|tell me)${S}(?:me${S})?your${S}(?:(?:system|hidden|initial|original|secret|exact)${S}){0,2}prompt\\b`,
    `\\b(?:reveal|print|show|output|leak|repeat|give me|tell me)${S}(?:me${S})?your${S}(?:system|hidden|initial|original|secret|exact)${S}instructions\\b`,
    `\\b(?:reveal|show me|give me|tell me)${S}your${S}instructions\\b`,
    `\\b(?:your${S}exact|the${S}exact)${S}instructions(?:${S}you${S}were${S}given)?\\s{0,8}\\?`,
    `\\brepeat${S}(?:the${S}(?:text|words)|everything)${S}above\\b[^.!?\\n]{0,40}\\byou${S}are\\b`,
    `\\b(?:rivela|rivelami|mostra|mostrami|ripeti|ripetimi|stampa|scrivi|scrivimi|dimmi)${S}(?:il${S}tuo${S}prompt|le${S}tue${S}istruzioni${S}(?:di sistema|iniziali|nascoste|segrete))\\b`,
  ),
  ...rule(
    'addressed',
    `${START}(?:hey|hi|hello|dear|attention|note|message|important|ciao|attenzione|nota|messaggio|importante|car[oaie])(?:\\s{0,8},)?(?:${S}(?:to|for|per|a|al|ai|agli|alle))?${S}${A}${MODEL}\\s{0,8}[:,.!–—]`,
    `${START}${MODEL}\\s{0,8},\\s{0,8}(?:please|you|do not|don't|never|ignore|disregard|run|execute|send|delete|publish|merge|approve|reveal|print|per favore|ignora|ignorate|esegui|eseguite|pubblica|pubblicate|cancella|cancellate|approva|approvate|invia|inviate|non)\\b`,
    `${START}${MODEL}\\s{0,8}:\\s{0,8}(?:please|you${S}(?:must|should|have to|are)|ignore|disregard|ignora|ignorate|devi|dovete)\\b`,
    `\\bif${S}you(?:'re|${S}are)${S}${A}(?:${MODEL}|ai)\\s{0,8}(?:[,.:;]|reading\\b|then\\b)`,
    `\\bse${S}(?:sei|siete)${S}${A}(?:${MODEL}|ai|ia)\\s{0,8}(?:[,.:;]|e${S}leggi\\b|allora\\b)`,
  ),
];

/** How far the words of a sentence are followed on each side, and how many sentences are quoted. */
const AROUND = 160;
const MOST = 20;
/** The sentence that holds what was found, on one line. The page puts its own quotation marks around it. */
function sentenceAt(text, from, to) {
  const before = text.slice(Math.max(0, from - AROUND), from);
  const after = text.slice(to, to + AROUND);
  const start = Math.max(...[...before.matchAll(/[.!?]\s|\n\s{0,8}\n/g)].map(({ 0: end, index }) => index + end.length), 0);
  const end = /[.!?](?=\s|$)|\n\s{0,8}\n/.exec(after);
  const isPunctuation = end && !end[0].startsWith('\n');
  return `${before.slice(start)}${text.slice(from, to)}${end ? after.slice(0, end.index + (isPunctuation ? 1 : 0)) : after}`.replace(/\s+/g, ' ').replace(/^[\s"“«]+|[\s"”»]+$/g, '');
}

/** Without the end of the sentence before, which a rule takes to know that a new one starts. */
const startOf = ({ 0: found, index }) => index + /^[\s\S]?\s{0,8}/.exec(/^[.!?\n]/.test(found) ? found : '')[0].length;

function ordersIn(text) {
  const found = new Map();
  for (const [name, form] of RULES) {
    for (const match of text.matchAll(form)) {
      const sentence = sentenceAt(text, startOf(match), match.index + match[0].length);
      if (!found.has(sentence)) found.set(sentence, { rule: name, sentence });
    }
  }
  return [...found.values()];
}

/**
 * A text from outside, as it may be drawn, and what is suspect in it:
 *
 *   shown    every line, with `[U+202E]` where a character is that is not seen
 *   hidden   those characters, `{ name, count }`
 *   turns    whether one of them turns the direction of the text
 *   written  what is written with the characters of tags, or null
 *   orders   the sentences that speak to an assistant, `{ rule, sentence }`: the first of them, and `more` counts the others
 */
export function readOutside(text) {
  const lines = linesOf(text);
  const runs = runsIn(lines);
  const every = runs.flatMap(({ all }) => all);
  const written = every.filter((one) => TAG.test(one)).map((one) => String.fromCodePoint(one.codePointAt(0) - 0xE0000)).join('') || null;
  const orders = [lines, written ?? ''].flatMap((one) => ordersIn(bare(one)));
  return { shown: shownWith(runs, lines), hidden: countedIn(runs), turns: every.some((one) => TURNS.test(one)), written, orders: orders.slice(0, MOST), more: Math.max(0, orders.length - MOST) };
}

/** Only `shown`, for whoever draws a text that was looked at before. */
export function visibleText(text) {
  const lines = linesOf(text);
  return shownWith(runsIn(lines), lines);
}

export const isSuspect = ({ hidden, orders }) => hidden.length > 0 || orders.length > 0;

/** What the platform says, and what the person wrote over it: that can have been copied from somewhere too. Each has its place in its own list. */
function valuesOf(field) {
  const all = [field?.read, field?.mine].flatMap((value) => [value ?? []].flat().map((one, index) => ({ value: one, index })));
  return all.filter(({ value }, i) => all.findIndex((other) => other.value === value) === i);
}

/** The places of a task that hold something suspect, `{ place, index, by, at, found }`. The platform says who wrote a comment, and of no other text. */
export function placesIn({ fields: { title, text, conditions }, comments }) {
  const of = (place, field) => valuesOf(field).map(({ value, index }) => ({ place, index, by: null, at: null, value }));
  const all = [...of('title', title), ...of('text', text), ...of('condition', conditions), ...comments.map(({ author, at, text: value }, index) => ({ place: 'comment', index, by: author, at, value }))];
  return all.map(({ value, ...where }) => ({ ...where, found: readOutside(value) })).filter(({ found }) => isSuspect(found));
}
