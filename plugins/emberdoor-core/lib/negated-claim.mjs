/**
 * Is a completion claim denied in its own clause ("the change is not ready to merge")? For the phrase floor
 * (lib/verify-phrase.mjs), which looks for a phrase and not for its meaning.
 *
 * It does not search for a "not" near the phrase: that is how "no errors, all tests pass" would get through. The
 * clause, from its start to the phrase, has to BE one of the few forms below, whole: a short subject, a verb in the
 * present, one negation, the phrase. Anything it does not recognise is a claim, as it was before.
 *
 * Refused as before, so: a question, "not only", "not X but", a negation in an earlier clause, two negations, a
 * past, a condition, somebody else's words in quotes or reported, and a sentence that goes on to take the denial back.
 *
 * Not seen: a later sentence that takes it back in words that are not on the list of claims.
 */
const BEFORE = 300;
const AFTER = 400;

/** Where a clause starts. `because` is not here: "not held because it is not ready" denies something else. */
const CLAUSE_START = /[.!?;:,](?=\s)|[\n()—–]|\s-\s|\s(?:and|so|but|e|quindi|ma)(?=\s)/g;
const SENTENCE_END = /[.!?](?=\s|$)|\n/;
const START = String.raw`^(?:[-*+•]\s+|\d{1,3}[.)]\s+)?(?:(?:and|so|but|because|since|e|quindi|ma|perché)\s+)?`;
const DETERMINER = String.raw`(?:the|this|that|my|our|your|its|a|la|il|lo|le|i|gli|questa|questo|queste|questi)`;
/** Not in a subject: with one of these the clause reports, denies or joins something. */
const NO_SUBJECT = String.raw`(?!(?:the|this|that|it|he|she|they|we|you|which|who|if|whether|to|not|no|non|che|says?|said|thinks?|thought|means?|claims?|claimed|dice|dicono|pensa)\s)`;
const SUBJECT = String.raw`(?:(?:it|this|we|they|i)|${DETERMINER}\s+(?:${NO_SUBJECT}[\p{L}\p{N}#][\p{L}\p{N}./#_-]{0,60}\s+){0,3}${NO_SUBJECT}[\p{L}\p{N}#][\p{L}\p{N}./#_-]{0,60})`;
const YET = String.raw`(?:\s+(?:yet|currently))?`;
const IS_NOT = String.raw`(?:\s+(?:is|are|am)(?:\s+still)?\s+not|(?:'s|'re|'m)(?:\s+still)?\s+not|\s+(?:still\s+)?(?:isn't|aren't))`;
const HAVE_NOT = String.raw`(?:\s+(?:have|has)\s+not|'ve\s+not|\s+(?:haven't|hasn't))`;
const NON = String.raw`(?:${DETERMINER}\s+(?:${NO_SUBJECT}[\p{L}\p{N}#][\p{L}\p{N}./#_-]{0,60}\s+){1,4})?non\s+(?:è|sono)(?:\s+ancora)?`;
const form = (body) => new RegExp(`${START}${body}\\s+$`, 'iu');

/** For each kind of claim, the text that has to stand between the start of its clause and the phrase. */
const DENIALS = [
  [/^(?:ready to|fully working|done and tested|verified and)/i, [form(`${SUBJECT}${IS_NOT}${YET}`), form(`(?:still\\s+)?not${YET}`), form(NON)]],
  [/^(?:fixed the|verified that)/i, [form(`${SUBJECT}${HAVE_NOT}${YET}`)]],
  [/^(?:all tests pass|everything works)/i, [form('not')]],
  [/^tests are passing/i, [form('not\\s+all(?:\\s+the)?')]],
];
/** What takes a denial back, or says that it is not the writer's own: in the same sentence. */
const TAKEN_BACK = /["“”«»?]|~~|(?<![\p{L}])(?:false|wrong|untrue|incorrect|myth|lie|mistake|joke|true|falso|falsa|sbagliato|vero)(?![\p{L}])/iu;
const GOES_ON = /(?<![\p{L}])(?:but|ma|bensì|rather|instead|anymore|any more|already|merged|shipped|deployed)(?![\p{L}])|^\s*,\s*(?:it|this|that|they|è)(?:'s|'re|\s)/iu;
const plain = (text) => text.replace(/[*_`]{1,3}(?=\S)|(?<=\S)[*_`]{1,3}/g, '').replaceAll('’', "'");

/** @param {string} message  @param {{0: string, index: number}} match  one match of a claim in it */
export function isDenied(message, match) {
  const forms = DENIALS.find(([claim]) => claim.test(match[0]))?.[1];
  if (!forms) return false;
  const before = message.slice(Math.max(0, match.index - BEFORE), match.index);
  const after = message.slice(match.index + match[0].length, match.index + match[0].length + AFTER);
  const end = SENTENCE_END.exec(after);
  const rest = plain(end ? after.slice(0, end.index + 1) : after);
  const starts = [...before.matchAll(CLAUSE_START)];
  const clause = plain(before.slice(starts.length ? starts.at(-1).index + starts.at(-1)[0].length : 0)).trimStart();
  if (!starts.length && match.index > BEFORE) return false;
  const sentence = [...before.matchAll(/[.!?]\s|\n/g)].at(-1);
  if (TAKEN_BACK.test(plain(before.slice(sentence ? sentence.index + 1 : 0)) + rest) || GOES_ON.test(rest)) return false;
  return forms.some((f) => f.test(clause));
}
