/**
 * The words a generated document may not say as our own conclusion. What a person of the project wrote is quoted, on lines
 * that begin with ">", and is not judged here. A tripwire on words, not a reading of what a sentence means: the same shape
 * as the claim guard of emberdoor-growth, written again because plugins are installed apart. Node standard library only.
 */
import { overQuoted } from './quotation.mjs';

const VERDICT = /(?<!-)\b(?:compliant|certified|fully conforms?|passes the audit|ready for certification)\b/gi;
const spoken = (text) => text.split('\n').map((l) => (/^\s*>/.test(l) ? '' : l));

/** [{ line, word }] of the verdicts in a document. */
export const verdictsIn = (text) => spoken(text).flatMap((l, i) => [...l.matchAll(VERDICT)].map((m) => ({ line: i + 1, word: m[0] })));

/** What is wrong with a generated document: a verdict, or more text of a standard than docs/adr/0015 allows. */
export function wrongDocument(name, text) {
  const parts = text.split(/^#{1,3} +/m).map((value, i) => ({ name: `${name}, heading ${i}`, value }));
  return [...verdictsIn(text).map((v) => `${name}: line ${v.line} says "${v.word}"`), ...overQuoted(parts)];
}

/** Words of a person, on lines that say so. */
export const quoted = (text) => String(text ?? '').split(/\r?\n/).filter((l) => l.trim()).map((l) => `> ${l.trim()}`).join('\n');
