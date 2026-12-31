/**
 * Levels and times of a safety function as people write them, in English and Italian (REQ-CONS-IND-053). Node standard
 * library only. A word is found and compared with what a person recorded; whether it is right is not judged.
 *
 *   levelsIn(text)      [{ said, key }]: "PL d", "performance level d", "SIL 2", "ASIL B", "category 3"
 *   valuesIn(text)      [{ said, key }]: a number with its unit
 *   stopTimesIn(text)   the times of the sentences that speak of a stop
 *
 * "PL a" and "PL e" are also words ("the PL a person assigns", "PL e SIL"), so those two need a sentence that reads as a level.
 */
const LEVELS = [
  ['PL', /\b(?:PL ?r?[ =:-]{0,2}(?:([b-d])(?![\w'’])|([ae])(?![\w'’]| (?:(?!(?:for|is|on|with|per|con|compliant|certified|rated|required|and|or|in|by|to)\b)[a-zà-ú]|A?SIL)))|(?:[Pp]erformance [Ll]evel|PERFORMANCE LEVEL|[Ll]ivello di prestazione)(?: \(?PLr?\)?)?[ =:]{1,3}"?([a-eA-E])(?![\w'’]))/g],
  ['ASIL', /\bASIL[ -]?([A-D])\b/g],
  ['SIL', /\b(?:SIL[ -]?([1-4])|(?:[Ss]afety [Ii]ntegrity [Ll]evel|[Ll]ivello di integrit[àa] della sicurezza)(?: \(?SIL\)?)? ?([1-4]))\b/g],
  ['CAT', /\b(?:[Cc]ategory|[Cc]ategoria|[Cc]at\.) ?(B|[1-4])\b/g],
];
const VALUE = /(?<![\w.,])(\d+(?:[.,]\d+)?)\s?(milliseconds?|millisecondi|seconds?|secondi|ms|s|sec|N|mm\/s|m\/s|kg|°C|bar)\b(?!\/)/g;
const STOP = /\b(?:stop\w*|halt\w*|brak\w*|responses?|reacts?|reaction|de-?energi[sz]\w*|arrest\w*|ferm\w*|fren\w*|rispo[ns]\w*|reazion\w*|e-?stop)\b/i;
/** In a page about anything, only the words of a stop count: "response" there is mostly a server's. */
const HALT = /\b(?:stop\w*|halt\w*|brak\w*|de-?energi[sz]\w*|arrest\w*|ferm\w*|fren\w*|e-?stop)\b/i;
const TIMES = { ms: 1, millisecond: 1, milliseconds: 1, millisecondi: 1, s: 1000, sec: 1000, second: 1000, seconds: 1000, secondi: 1000 };

export const levelsIn = (text) => LEVELS.flatMap(([kind, re]) => [...text.matchAll(re)].map((m) => ({ said: m[0], key: `${kind} ${m.slice(1).find(Boolean).toUpperCase()}` })));
export const valuesIn = (text) => [...text.matchAll(VALUE)].map((m) => {
  const n = Number(m[1].replace(',', '.'));
  return { said: m[0], key: Object.hasOwn(TIMES, m[2]) ? `${n * TIMES[m[2]]} ms` : `${n} ${m[2]}` };
});
export const stopTimesIn = (text, page = false) => text.split(/(?<=[.!?;])\s+|\n/).filter((s) => (page ? HALT : STOP).test(s)).flatMap(valuesIn).filter((v) => v.key.endsWith(' ms'));
/** One of each key, in the order they stand. */
export const once = (list) => list.filter((x, i) => list.findIndex((y) => y.key === x.key) === i);
