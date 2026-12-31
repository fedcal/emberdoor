import { parseLine } from './parse.js';

/** Feed a document in pieces: push() returns the records completed by a piece, end() the last one if it has no line ending. */
export function reader() {
  let rest = '';
  return {
    push(piece) {
      const lines = (rest + piece).split('\n');
      rest = lines.pop();
      return lines.map((l) => l.replace(/\r$/, '')).filter((l) => l.length > 0).map(parseLine);
    },
    end() {
      const last = rest;
      rest = '';
      return last.length > 0 ? [parseLine(last)] : [];
    },
  };
}
