/**
 * The phrases a skill or an agent says it is chosen by, and which of them two assets share (ROADMAP
 * M103, question Q62). Names and phrases are compared for equality, never by a score of likeness.
 *
 * A trigger phrase is a clause of the sentence that says when to use the asset ("Use when …, when …,
 * or before …") or a request quoted in it ("why did the bill go up"). A sentence that says when NOT
 * to use the asset names other assets' phrases on purpose, so it is left out.
 */
const WHEN = /\b(?:use|invoke|used|run|call|delegate|must be used)\b[^.]*?\b(?:when(?:ever)?|before|after|for|during|if|while|to|once|at|on|in)\b|\b(?:when(?:ever)?|before|after)\b/i;
const NOT = /\b(?:not for|do not use|don't use|never use|not to|not when)\b/i;
const LEAD = /^(?:(?:and|or|also|it|this|here|use|used|invoke|run|call|delegate|proactively|immediately|when|whenever|before|after|for|during|if|while|to|once|at|the user|a user|someone|somebody|you|they|asks?|says?|wants?|needs?|is asked|are asked|about|that|whether)\s+)+/;
/** Words that say nothing about the work. A clause made only of these fits every request. */
const EMPTY = new Set(('a an and any anything appropriate applicable are as ask asked asking asks assistance be by can do does doing for general help helpful if in is it its like may more '
  + 'necessary need needed needs of on or please possible relevant request requested requests required requires should some someone something suitable support task tasks that the their them there these thing things '
  + 'this to use used useful user users want wanted wants when whenever will with work working you your').split(' '));

const plain = (text) => text.toLowerCase().replace(/[“”]/g, '"').replace(/[’]/g, "'").replace(/[^\p{L}\p{N}'"+#./ -]/gu, ' ').replace(/\s+/g, ' ').trim();
const phraseOf = (text) => plain(text).replace(/"/g, '').replace(LEAD, '').replace(/^[ .'-]+|[ .'-]+$/g, '');
const words = (phrase) => phrase.split(/[^\p{L}\p{N}+#]+/u).filter(Boolean);
export const isGeneric = (phrase) => words(phrase).every((w) => EMPTY.has(w));

const sentences = (text) => text.split(/(?<=[.!?])\s+(?=\p{Lu}|")/u);

/** Every phrase of a description, in order and once. Clauses of one word are too short to compare. */
export function triggerPhrases(description) {
  const when = sentences(String(description ?? '')).filter((s) => WHEN.test(s) && !NOT.test(s));
  const phrases = when.flatMap((sentence) => {
    const quoted = [...sentence.replace(/[“”]/g, '"').matchAll(/"([^"]{3,120})"/g)].map((m) => m[1]);
    const rest = sentence.replace(/[“”]/g, '"').replace(/"[^"]*"/g, ' ');
    const at = rest.search(WHEN);
    const clauses = (at === -1 ? rest : rest.slice(at)).split(/[,;:()—–]|\s-\s|\bor\b/);
    return [...quoted, ...clauses].map(phraseOf);
  });
  return [...new Set(phrases)].filter(Boolean);
}

/** The phrases two assets can be told apart by: more than one word, and not made of empty words only. */
export const tellingPhrases = (description) => triggerPhrases(description).filter((p) => words(p).length > 1 && !isGeneric(p));

/** Does the description say when, and only in words that fit every request? */
export function onlyGenericWhen(description) {
  const phrases = triggerPhrases(description);
  const said = sentences(String(description ?? '')).some((s) => WHEN.test(s) && !NOT.test(s));
  return said && phrases.every(isGeneric);
}

/** `[{ a, b, shared }]`: pairs of `assets` (`{ file, description }`) that share `limit` phrases or more. */
export function sharedTriggers(assets, limit) {
  const all = assets.map((x) => ({ file: x.file, phrases: new Set(tellingPhrases(x.description)) }));
  return all.flatMap((a, i) => all.slice(i + 1).flatMap((b) => {
    const shared = [...a.phrases].filter((p) => b.phrases.has(p));
    return shared.length >= limit ? [{ a: a.file, b: b.file, shared }] : [];
  }));
}
