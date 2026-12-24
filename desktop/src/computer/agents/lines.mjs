import { StringDecoder } from 'node:string_decoder';

/** Longer than any message seen so far; a line beyond it is skipped, so that one program cannot fill the memory. */
export const LONGEST_LINE = 32 * 1024 * 1024;

/**
 * Whole lines out of the pieces a program prints: a piece can stop anywhere, also in the middle of a letter.
 * `onSkipped` is told of each line that was too long, and `end` says whether half a line was left.
 */
export function createLines({ onLine, onSkipped, longest = LONGEST_LINE }) {
  const decoder = new StringDecoder('utf8');
  let parts = [];
  let length = 0;
  let skipping = false;

  function keep(text) {
    if (skipping || text === '') return;
    length += text.length;
    if (length > longest) { skipping = true; parts = []; } else parts.push(text);
  }
  function finish() {
    if (skipping) onSkipped();
    else if (length > 0) onLine(parts.join(''));
    [parts, length, skipping] = [[], 0, false];
  }
  return {
    write(piece) {
      const [first, ...rest] = decoder.write(piece).split('\n');
      keep(first);
      for (const text of rest) { finish(); keep(text); }
    },
    end: () => skipping || length > 0,
  };
}
