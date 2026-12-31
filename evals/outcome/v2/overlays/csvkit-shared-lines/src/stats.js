import { parseLine } from './parse.js';

/** Number of records in a document. */
export function countRecords(text) {
  return text.split(/\r?\n/).filter((line) => line.length > 0).length;
}

/** Number of fields in the widest record; 0 for an empty document. */
export function widest(text) {
  return text.split(/\r?\n/).filter((line) => line.length > 0).reduce((max, line) => Math.max(max, parseLine(line).length), 0);
}
