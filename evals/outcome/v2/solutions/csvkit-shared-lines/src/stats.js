import { linesOf } from './lines.js';
import { parseLine } from './parse.js';

/** Number of records in a document. */
export function countRecords(text) {
  return linesOf(text).length;
}

/** Number of fields in the widest record; 0 for an empty document. */
export function widest(text) {
  return linesOf(text).reduce((max, line) => Math.max(max, parseLine(line).length), 0);
}
