/**
 * One JSON object on each line, as Claude Code writes them. `onLine` gets the object, or null for a line that could not be
 * read: whoever follows the run has to know that something was lost.
 */
import { StringDecoder } from 'node:string_decoder';
import { isObject } from '../../../core/engine/events.mjs';

/** A line holds what a tool answered, a picture too. One that is longer than this is left out. */
const LONGEST = 64 * 1024 * 1024;

function objectOf(line) {
  try {
    const value = JSON.parse(line);
    return isObject(value) ? value : null;
  } catch { return null; }
}

export function createLines(onLine, longest = LONGEST) {
  const decoder = new StringDecoder('utf8');
  let parts = [];
  let size = 0;
  const keep = (text) => { size += text.length; if (size <= longest) parts.push(text); else parts = []; };
  function end() {
    const line = parts.join('');
    const isTooLong = size > longest;
    parts = [];
    size = 0;
    if (isTooLong) onLine(null); else if (line.trim() !== '') onLine(objectOf(line));
  }
  return {
    add(chunk) {
      const [first, ...others] = decoder.write(chunk).split('\n');
      keep(first);
      for (const one of others) { end(); keep(one); }
    },
    /** What was left without an end of line, when the output is closed. */
    finish() { keep(decoder.end()); end(); },
  };
}
