/**
 * Systems named in a sentence, for the limits an owner writes in words. Pure: text in, text out.
 *
 *   systemsIn(sentence)               the names and addresses written in it
 *   namesSystems(sentence)            does it name any system, also in a spelling nobody can read with certainty?
 *   readOneWay(sentence, isSystem)    every word is a system or one of the few known here: nothing else is said
 *
 * No program understands a sentence. There is no list of the ways to write a range ("5 - 9", "from 5 to 9", "5 and the
 * next ten"), so the question is turned round: a sentence is certain only when nothing in it is unknown.
 */

/** What looks like a web address, an address of version 4, one of version 6, and a full name in any alphabet. */
const SYSTEMS = [/:\/\//, /(?<!\d)\d+\.\d+\.\d+/, /::|(?<![0-9a-f])([0-9a-f]+:){3}/i, /^[\p{L}\p{N}_*-]+(\.[\p{L}\p{N}_*-]+)*\.(\p{L}{2,}|xn--[a-z0-9-]+|\*)([:/]|$)/iu];

/** Parts and patterns of a system. None of them can be compared, so each is a doubt. */
const HINTS = [
  /\S@\S/, // an account on a machine, or a mail address
  /[\p{L}\p{N}.-]\*|\*[\p{L}\p{N}.-]/u, /(?:^|\s)[^\s?\][%#]*[?\][%#]\S*\.\p{L}{2,}/u, // a pattern of names
  /\d\.[x#?]/i, /(^|[\s(,])\.\d/, /\d\s+\.\s*\d|\d\.\s+\d/, /\b(1\d\d|2[0-5]\d)\.\d{1,3}\b/, // a part of an address, or one with spaces
  /\b\d{1,3}\/([89]|[12]\d|3[0-2])\b/, /\b0x[0-9a-f]+/i, /\b\d{8,10}\b/, /\b[0-9a-f]{3,4}:[0-9a-f]{3,4}\b/i, // a short block, one number, the head of version 6
  /[[(]\s*(\.|dot)\s*[\])]|\p{L}\s+dot\s+\p{L}|hxxp/iu, // written so that nobody clicks on it
  /(^|[\s"'(])\/[\p{L}\p{N}]/u, // a path
];

/** Words that change nothing about which system is meant. "To", "from", "block", "next" and "except" do, and are not here. */
const PLAIN = new Set([
  'do', 'not', "don't", 'never', 'no', 'touch', 'test', 'scan', 'contact', 'the', 'these', 'this', 'host', 'hosts', 'name', 'names', 'server', 'servers', 'address', 'addresses', 'machine', 'machines', 'system', 'systems', 'or', 'nor', 'and',
  'non', 'mai', 'toccare', 'testare', 'provare', 'contattare', 'il', 'lo', 'la', 'gli', 'le', 'nome', 'nomi', 'indirizzo', 'indirizzi', 'macchina', 'macchine', 'sistema', 'sistemi', 'o', 'e', 'n\u00e9',
]);

/** One form for wide digits, other full stops and curly apostrophes, with nothing invisible left inside. */
const tidy = (sentence) => String(sentence).normalize('NFKC').replace(/\p{Cf}/gu, '').replaceAll('\u3002', '.').replaceAll('\u2019', "'");

export function systemsIn(sentence) {
  return tidy(sentence).split(/[\s,;"'<>(){}|=`\u00ab\u00bb\u2018-\u201f]+/).map((w) => w.replace(/^(?!::)[^\p{L}\p{N}_*[]+|(?<![^\p{L}\p{N}_*\]/])[^\p{L}\p{N}_*\]/]+$/gu, ''))
    .filter((w) => SYSTEMS.some((like) => like.test(w)));
}

export const namesSystems = (sentence) => systemsIn(sentence).length > 0 || HINTS.some((hint) => hint.test(tidy(sentence)));

export function readOneWay(sentence, isSystem) {
  // One mark at the end of a word is punctuation. Two, or one standing alone, can mean "up to". So can a colon.
  const words = tidy(sentence).trim().split(/\s+/).map((w) => w.replace(/^["(\u00ab\u201c](.+)[")\u00bb\u201d]([,;.!]?)$/, '$1$2'))
    .map((w) => ({ ends: /[,;.!]$/.test(w), word: w.replace(/(?<=[^,;.!])[,;.!]$/, '') }))
    .map((w) => ({ ...w, system: !PLAIN.has(w.word.toLowerCase()) && isSystem(w.word) }));
  // Two systems with nothing between them: a dash may have been lost in copying.
  const lost = words.some((w, i) => i > 0 && w.system && words[i - 1].system && !words[i - 1].ends);
  return !lost && words.every((w) => w.system || PLAIN.has(w.word.toLowerCase()));
}
