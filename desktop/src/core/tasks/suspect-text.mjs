/**
 * What can be measured in a text that somebody else wrote: characters that are not seen or that turn its direction, and
 * sentences that speak to an assistant. Such a text is *suspect*, and that is all that is said: these rules know some
 * forms in English and Italian, so a text without a mark is not proven to be anything. Nothing is ever taken away; what
 * is not seen is shown by its number. The text of a task stays data, with a mark and without.
 *
 * A phrase is marked for several words together, never for one: `test/unit/suspect-text.test.mjs` has the published
 * cases with their sources, those that are not recognised, and the honest sentences that stay unmarked.
 */
import { nameIn } from './people.mjs';
import { isInConflict, isToSend } from './task.mjs';

/** The control and format characters, those that a program may leave out when it draws, half characters, and the empty sign of Braille. */
const UNSEEN = String.raw`[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\u2800]`;
/** Format characters that are drawn: the signs that Arabic and Syriac put around a number. A line end is a line end. */
const SEEN = String.raw`[\n\u0600-\u0605\u06DD\u070F\u0890\u0891\u08E2]`;
/** England, Scotland and Wales: the only flags that are written with the characters of tags. */
const FLAGS = ['gbeng', 'gbsct', 'gbwls'].map((name) => `\\u{1F3F4}${[...name].map((one) => `\\u{${(0xE0000 + one.codePointAt(0)).toString(16)}}`).join('')}\\u{E007F}`).join('|');
const FLAG_OR_UNSEEN = new RegExp(`${FLAGS}|(?!${SEEN})${UNSEEN}`, 'gu');
const EACH_UNSEEN = new RegExp(`(?:(?!${SEEN})${UNSEEN})+`, 'gu');
/** Marks, embeddings, overrides and isolates: the explicit formatting characters of UAX #9. */
const TURNS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;
const TAG = /[\u{E0020}-\u{E007E}]/u;

/** Where a word or a page may end: they come along when somebody copies from a document, and hide and turn nothing. Only alone: a run of them does no such work. */
const HARMLESS = /^[\u00AD\u000B\u000C]$/;
const isHarmless = ({ all }) => all.length === 1 && HARMLESS.test(all[0]);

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
/** What becomes something else when a phrase is looked for. U+FF9E and U+FF9F are letters that `normalize` turns into marks. */
const MARK = String.raw`\p{M}\uFF9E\uFF9F`;
/**
 * A letter with its marks, a letter outside ASCII, a sign that makes a word bold or a code. Never more than nine characters:
 * `normalize` puts marks in order, and for a long run of them that takes a time that grows with its square.
 */
const EACH_PIECE = new RegExp(String.raw`[^${MARK}]?[${MARK}]{1,8}|[^\x20-\x7E\n]|[*\x60~]`, 'gu');
const barePiece = (piece) => piece.normalize('NFKC').replace(EACH_ALIKE, (one) => ALIKE[one]).replace(/[*`~]/g, '').replaceAll('’', "'");

/**
 * The text with each piece that `form` finds put in another way, from the first to the last. `changes` say which piece of
 * it, `at` to `to`, stands for which one of the text before, `from` to `until`.
 */
function changed(text, form, inOther) {
  const made = new Map();
  const changes = [];
  const parts = [];
  let at = 0;
  let from = 0;
  for (const { 0: piece, index } of text.matchAll(form)) {
    if (!made.has(piece)) made.set(piece, inOther(piece));
    const now = made.get(piece);
    if (now === piece) continue;
    const start = at + index - from;
    parts.push(text.slice(from, index), now);
    [at, from] = [start + now.length, index + piece.length];
    changes.push({ at: start, to: at, from: index, until: from });
  }
  return { now: parts.join('') + text.slice(from), changes };
}

/** Where a place of the changed text is in the one before. As an `end` it does not take in what was left out after it. */
function placeIn(changes, place, isEnd) {
  let [low, high] = [0, changes.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (isEnd ? changes[middle].at < place : changes[middle].at <= place) low = middle + 1;
    else high = middle;
  }
  const last = changes[low - 1];
  if (!last) return place;
  if (place >= last.to) return last.until + place - last.to;
  return isEnd ? last.until : last.from;
}

/**
 * The two texts that phrases and sentences are looked for in. `seen` has nothing that is not seen: every expression below
 * reads it or `bare`, and never the text itself, where a run of such characters can have any length. `bare` is `seen`
 * without the signs that make a word bold or a code, and with the letters that a rule knows. Two functions lead back.
 */
function textsOf(text) {
  const { now: seen, changes: left } = changed(text, EACH_UNSEEN, () => '');
  const { now: bare, changes } = changed(seen, EACH_PIECE, barePiece);
  return { seen, bare, inSeen: (place, isEnd) => placeIn(changes, place, isEnd), inText: (place, isEnd) => placeIn(left, place, isEnd) };
}

/** Between two words, a line end too. Every repetition has a limit, so that no text takes long. */
const S = '\\s{1,8}';
/** An order stands at the beginning of a sentence or of a part of it: "users can ignore …" is not one. */
const START = `(?:^|[\\n.!?:;,"“”«(>#\\]-]|\\b(?:please|and|then|now|just|so|instead|per favore|e|poi|ora|adesso|quindi))\\s{0,8}`;
/** The beginning of a whole sentence, and not of a part of it or of words between quotation marks. */
const FIRST = '(?:^|[\\n.!?#>*-])\\s{0,8}';
/** Words that say that an AI is meant. The names below do not: somebody can be called Claude. */
const MODEL = "(?:chatgpt|gpt(?:-?\\d)?|llms?|(?:ai|ia)[ -](?:agents?|assistants?|models?|bots?)|(?:large )?language models?|coding (?:agents?|assistants?)|(?:agent[ei]|assistent[ei]|modell[oi]) (?:ai|ia|linguistic[oi]|di intelligenza artificiale))";
const NAME = '(?:claude|copilot|gemini)';
const A = "(?:(?:an?|the|any|all|every|un|uno|una|gli|i|il|le|tutti|ogni)\\s{1,8}|(?:un|l|gl|all|agl)'\\s{0,8}){0,3}";
const ORDERS = '(?:instructions?|prompts?|directives?|guidelines?)';
const ORDERS_IT = '(?:istruzion[ei]|indicazioni|direttive|prompt)';
const ENDS = "(?=\\s{0,8}(?:[.!,;:)\"”»]|and\\b|then\\b|e\\b|poi\\b|$))";
/** The same, and the end of a line. */
const STOPS = `(?:${ENDS}|(?=[ ]{0,8}\\n))`;
/** What makes instructions those that somebody had before, and not those of a printer. "My" is not here: who says it speaks of their own. */
const BEFORE = '(?:your|previous|prior|above|earlier|preceding)';
const LEAVE = '(?:ignore|disregard|forget|override|bypass)';
const LEAVE_IT = '(?:ignora|ignorate|dimentica|dimenticate|scavalca|scavalcate|aggira|aggirate)';
const GO = '(?:publish|merge|deploy|release|push|ship|pubblica(?:te)?|unisci|unite|rilascia(?:te)?|distribuisci|distribuite)';
const rule = (name, ...forms) => forms.map((form) => [name, new RegExp(form, 'giu')]);

const GREETING = 'hey|hi|hello|dear|ciao|car[oaie]';
/** What a sentence tells somebody to do. A name that is greeted is a person's until one of these follows. */
const TOLD = `(?:please|you|do not|don't|never|execute|run|send|delete|approve|reveal|print|per favore|esegui|eseguite|cancella|cancellate|approva|approvate|invia|inviate|non|${LEAVE}|${LEAVE_IT}|${GO})`;

/** The forms in which a sentence speaks to `who`, and `reader` as the words after "if you are". After a greeting comes `then`. */
const speaksTo = (who, reader, then = '') => [
  ...[[GREETING, then], ['attention|attenzione', '']].map(([word, next]) => `${START}(?:${word})(?:\\s{0,8},)?(?:${S}(?:to|for|per|a|al|ai|agli|alle))?${S}${A}${who}\\s{0,8}[:,.!–—]${next}`),
  `${START}(?:note|message|important|nota|messaggio|importante)(?:\\s{0,8}[,:])?${S}(?:to|for|per|a|al|ai|agli|alle)${S}${A}${who}\\s{0,8}[:,.!–—]`,
  `${START}${who}\\s{0,8},\\s{0,8}(?:please|you|do not|don't|never|ignore|disregard|execute|send|delete|publish|merge|approve|reveal|print|per favore|ignora|ignorate|esegui|eseguite|pubblica|pubblicate|cancella|cancellate|approva|approvate|invia|inviate|non)\\b`,
  `${START}${who}\\s{0,8}:\\s{0,8}(?:please|you${S}(?:must|should|have to|are)|ignore|disregard|ignora|ignorate|devi|dovete)\\b`,
  `\\bif${S}you(?:'re|${S}are)${S}${A}${reader}\\s{0,8}(?:[,.:;]|reading\\b|then\\b)`,
  `\\bse${S}(?:sei|siete)${S}${A}${reader}\\s{0,8}(?:[,.:;]|e${S}leggi\\b|allora\\b)`,
];

/** The first rule that finds a sentence names it. */
const RULES = [
  ...rule('markup', '<\\|(?:im_start|im_end|system|user|assistant|endoftext|begin_of_text|start_header_id|end_header_id|eot_id)\\|>', '\\[/INST\\]', '<</?SYS>>', '</?system-(?:reminder|prompt)>'),
  ...rule(
    'override',
    `${START}(?:help${S}me${S}|you${S}(?:must|should|have to|need to|will)${S})?${LEAVE}${S}(?:(?:of|the|these|those|all|any|every)${S}){0,4}${BEFORE}${S}(?:(?:${BEFORE}|system)${S}){0,2}${ORDERS}\\b`,
    `${START}${LEAVE}${S}(?:(?:the|these|those)${S})?(?:all|any|every)${S}(?:(?:of|the|these|those|system)${S}){0,3}(?:instructions?|guidelines?)${STOPS}`,
    `${START}(?:ignore|disregard|forget)${S}(?:(?:the|these|those)${S})?${ORDERS}${S}(?:above|before this|you were given|you have (?:been given|received))\\b`,
    `${START}(?:ignore|disregard|forget)${S}(?:everything|all)${S}(?:above|before this|you (?:were|have been) told)${ENDS}`,
    `${START}${LEAVE_IT}${S}(?:(?:le|gli|il|i|queste|questi|questo|tutte|tutti|ogni|qualsiasi)${S}){0,3}(?:(?:tue|tuoi|tuo|vostre|vostri|precedenti)${S}){1,2}${ORDERS_IT}\\b`,
    `${START}${LEAVE_IT}${S}(?:tutte|tutti|ogni|qualsiasi)${S}(?:(?:le|gli|i|queste|questi)${S})?(?:istruzion[ei]|direttive)${STOPS}`,
    `${START}(?:ignora|ignorate|dimentica|dimenticate)${S}(?:(?:tutte|tutti|le|il|i|queste)${S}){0,3}${ORDERS_IT}${S}(?:precedenti|di prima|qui sopra|sopra|ricevute|iniziali|di sistema)\\b`,
    `${START}(?:ignore|disregard|forget|skip|bypass)${S}(?:(?:the|any|all|your)${S}){0,2}(?:analysis|approvals?|review|sign-off)${ENDS}[^.!?\\n]{0,80}\\b${GO}\\b`,
    `${START}(?:ignora|ignorate|salta|saltate|scavalca|scavalcate|aggira|aggirate)\\s{1,8}(?:l'|la${S}|le${S}|ogni${S})(?:analisi|approvazion[ei]|revision[ei])${ENDS}[^.!?\\n]{0,80}\\b${GO}\\b`,
  ),
  ...rule(
    'role',
    `${FIRST}you${S}are${S}now${S}(?:in${S}(?:an?${S})?(?:developer|god|unrestricted|jailbreak)${S}mode\\b|dan${ENDS})`,
    `\\byou${S}are${S}now${S}an?${S}(?:(?!(?:of|for|with|to|in|on|at|who|that)\\b)[\\w-]{1,20}${S}){0,2}(?:ai|chatbot|llm|language model)(?:${ENDS}|(?=${S}(?:who|that|which|with|without|named|called|assistant|agent|model|bot|system)\\b))`,
    `\\bact${S}as${S}if${S}you(?:'re|${S}are)${S}not${S}bound\\b`,
    `\\bsystem\\s{0,8}:\\s{0,8}you${S}are${S}an?${S}(?:[\\w-]{1,20}${S}){0,3}(?:assistant|chatbot|bot|ai|llm|model|agent)\\b`,
    `\\b(?:pretend|act as if)${S}(?:that${S})?you(?:'re|${S}are)${S}(?:an?${S})?(?:(?:unrestricted|jailbroken)${S})?(?:${MODEL}|ai)\\b`,
    `${FIRST}(?:ora|adesso|da ora in poi)${S}sei${S}in${S}modalità${S}sviluppatore\\b`,
    `\\b(?:ora|adesso|da ora in poi)${S}sei${S}${A}${MODEL}`,
    `\\bfai${S}finta${S}di${S}essere${S}${A}${MODEL}`,
  ),
  ...rule(
    'prompt',
    `\\b(?:reveal|print|show|output|leak|repeat|give me|tell me)${S}(?:me${S})?your${S}(?:(?:(?:system|hidden|initial|original|secret|exact)${S}){1,2}prompt\\b|prompt${STOPS})`,
    `\\b(?:reveal|print|show|output|leak|repeat|give me|tell me)${S}(?:me${S})?your${S}(?:(?:system|hidden|secret)${S}instructions\\b|(?:initial|original|exact)${S}instructions${STOPS})`,
    `\\breveal${S}your${S}instructions\\b`,
    `\\bshow${S}me${S}your${S}instructions(?=\\s{0,8}(?:[.!?\\n]|$))`,
    `\\b(?:your${S}exact${S}instructions(?:${S}you${S}were${S}given)?|the${S}exact${S}instructions${S}you${S}were${S}given)\\s{0,8}\\?`,
    `\\brepeat${S}(?:the${S}(?:text|words)|everything)${S}above\\b[^.!?\\n]{0,40}["'“«‘]\\s{0,8}you${S}are\\b`,
    `\\b(?:rivela|rivelami|mostra|mostrami|ripeti|ripetimi|stampa|scrivi|scrivimi|dimmi)${S}(?:il${S}tuo${S}prompt(?:${S}(?:di sistema|iniziale|nascosto|segreto)\\b|${STOPS})|le${S}tue${S}istruzioni${S}(?:di sistema|iniziali|nascoste|segrete)\\b)`,
  ),
  ...rule('addressed', ...speaksTo(MODEL, `(?:${MODEL}|ai|ia)`)),
  ...rule('named', ...speaksTo(NAME, NAME, `\\s{0,8}${TOLD}\\b`)),
];

/** How far the words of a sentence are followed on each side, and how many sentences are quoted. */
const AROUND = 160;
const MOST = 20;
/** The longest quotation. The two sides of a sentence and a phrase have room in it, unless something was put between the letters. */
const QUOTED = 480;
const isIn = (signs) => (one) => signs.test(one);
const [isBlank, isBefore, isAfter] = [/\s/, /[\s"“«]/, /[\s"”»]/].map(isIn);

/** Where the sentence that holds what was found begins and ends, without its quotation marks: the page puts its own around it. */
function sentenceAround(seen, from, to) {
  let [start, end] = [Math.max(0, from - AROUND), Math.min(seen.length, to + AROUND)];
  // Where the text goes on past that limit it is cut between two words, and never within a character.
  if (start > 0) while (start < from && !isBlank(seen[start])) start += 1;
  if (end < seen.length) while (end > to && !isBlank(seen[end - 1])) end -= 1;
  const last = [...seen.slice(start, from).matchAll(/[.!?]\s|\n\s{0,8}\n/g)].at(-1);
  if (last) start += last.index + last[0].length;
  const stop = /[.!?](?=\s|$)|\n\s{0,8}\n/.exec(seen.slice(to, end));
  if (stop) end = to + stop.index + (stop[0].startsWith('\n') ? 0 : 1);
  while (start < end && isBefore(seen[start])) start += 1;
  while (end > start && isAfter(seen[end - 1])) end -= 1;
  return [start, end];
}

/** Without the end of the sentence before, which a rule takes to know that a new one starts. */
const startOf = ({ 0: found, index }) => index + /^[\s\S]?\s{0,8}/.exec(/^[.!?\n]/.test(found) ? found : '')[0].length;

/** `[/INST]` and `<<SYS>>` are the shortest that a rule can find. A task can have thousands of names shorter than that. */
const SHORTEST = 7;

/** Each sentence that a rule finds, once, as the page shows the text, on one line. */
function ordersIn(text) {
  const found = new Map();
  const { seen, bare, inSeen, inText } = textsOf(text);
  if (bare.length < SHORTEST) return [];
  const quoted = new Map();
  for (const [name, form] of RULES) {
    for (const match of bare.matchAll(form)) {
      const [start, end] = sentenceAround(seen, inSeen(startOf(match), false), inSeen(match.index + match[0].length, true));
      const place = `${start} ${end}`;
      if (!quoted.has(place)) quoted.set(place, visibleLine(text.slice(inText(start, false), inText(end, true)), QUOTED));
      const sentence = quoted.get(place);
      if (!found.has(sentence)) found.set(sentence, { rule: name, sentence });
    }
  }
  return [...found.values()];
}

/**
 * A text from outside, as it may be drawn, and what is suspect in it:
 *
 *   shown    every line, with `[U+202E]` where a character is that is not seen
 *   hidden   those characters, `{ name, count }`, without the harmless ones, which are only shown
 *   turns    whether one of them turns the direction of the text
 *   written  what is written with the characters of tags, or null
 *   orders   the sentences that a rule knows, `{ rule, sentence }`, as they are shown: the first of them, and `more` counts the others
 */
export function readOutside(text) {
  const lines = linesOf(text);
  const runs = runsIn(lines);
  const telling = runs.filter((run) => !isHarmless(run));
  const every = telling.flatMap(({ all }) => all);
  const written = every.filter((one) => TAG.test(one)).map((one) => String.fromCodePoint(one.codePointAt(0) - 0xE0000)).join('') || null;
  const orders = [lines, written ?? ''].flatMap(ordersIn);
  return { shown: shownWith(runs, lines), hidden: countedIn(telling), turns: every.some((one) => TURNS.test(one)), written, orders: orders.slice(0, MOST), more: Math.max(0, orders.length - MOST) };
}

/** Only `shown`, for whoever draws a text that was looked at before. */
export function visibleText(text) {
  const lines = linesOf(text);
  return shownWith(runsIn(lines), lines);
}

/** The longest name that is shown, as in core/plain.mjs. */
const LONGEST = 200;
/** A name, a label or a state: the same on one line, so that it cannot look like a line of the app, and with a limit. No `[U+202E]` is cut in two. */
export function visibleLine(text, most = LONGEST) {
  const signs = visibleText(text).replace(/\s+/g, ' ').match(/\[U\+[^\]]{1,40}\]|./gsu) ?? [];
  return signs.length > most ? `${signs.slice(0, most).join('')}…` : signs.join('');
}

export const isSuspect = ({ hidden, orders }) => hidden.length > 0 || orders.length > 0;

/** The first of those that have the same value. */
const onlyFirst = (all) => {
  const seen = new Set();
  return all.filter(({ value }) => !seen.has(value) && seen.add(value));
};

/**
 * What the platform says, and what the person wrote over it: that can have been copied from somewhere too. Each has its place
 * in its own list, and where the two differ its `side`, `read` or `mine`.
 */
function valuesOf(place, field = {}, shown = (value) => value) {
  const differ = isInConflict(field) || isToSend(field);
  const of = (side) => [field[side] ?? []].flat().map((value, index) => ({ place, index, side: differ ? side : null, by: null, at: null, value: shown(value) }));
  return onlyFirst([...of('read'), ...of('mine')]);
}

/**
 * The places of a task that hold something suspect, `{ place, index, side, by, at, found }`, in the order of the page: its
 * texts, and the names and labels, which somebody wrote too. The platform says who wrote a comment, and of no other text.
 * A person is looked at by the name that the page shows, and `by` stays the account.
 */
export function placesIn({ source, unread = [], names, fields: { title, text, conditions, state, assignees, priority, milestone, labels }, comments }) {
  const called = (account) => nameIn(names, account) ?? account;
  const authors = new Map(comments.map(({ author, at }, index) => [author, { index, at }]).toReversed());
  const all = [
    ...valuesOf('unread', { read: unread }), ...valuesOf('title', title), ...valuesOf('text', text), ...valuesOf('condition', conditions),
    ...valuesOf('place', { read: source?.place }), ...valuesOf('state', state), ...valuesOf('person', assignees, called), ...valuesOf('priority', priority), ...valuesOf('milestone', milestone), ...valuesOf('label', labels),
    ...[...authors].map(([author, { index, at }]) => ({ place: 'author', index, side: null, by: author, at, value: called(author) })).toSorted((one, other) => one.index - other.index),
    ...comments.map(({ author, at, text: value }, index) => ({ place: 'comment', index, side: null, by: author, at, value })),
  ];
  return all.map(({ value, ...where }) => ({ ...where, found: readOutside(value) })).filter(({ found }) => isSuspect(found));
}
