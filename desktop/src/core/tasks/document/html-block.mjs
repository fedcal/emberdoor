/** A comment, or an element that is left out with what it holds, from the start of a Markdown line to where it ends. */
import { leading } from './lines.mjs';
import { tagAt, WITH_CONTENT } from './tags.mjs';

function opening(line) {
  const start = leading(line);
  if (start > 3 || line[start] !== '<') return null;
  if (line.startsWith('<!--', start)) return { end: '-->', from: start + 4, count: 'comments' };
  const tag = tagAt(line, start) ?? tagAt(`${line} `, start);
  return tag && !tag.closing && WITH_CONTENT.has(tag.name) ? { end: `</${tag.name}`, from: start + 1, count: 'active' } : null;
}

/** One that never closes is not a block: its words are then read as any other, and shown. */
export function htmlBlock(state) {
  const found = opening(state.lines[state.at]);
  if (!found) return false;
  const at = state.find(found.end, state.offsets[state.at] + found.from);
  if (at === -1) return false;
  while (state.offsets[state.at + 1] <= at) state.at += 1;
  const last = state.lines[state.at];
  const within = at - state.offsets[state.at];
  const after = found.count === 'comments' ? within + 3 : last.indexOf('>', within) + 1 || last.length;
  state.shared.left[found.count] += 1;
  const rest = last.slice(after).trimStart();
  if (rest === '') state.at += 1;
  else {
    // What follows on the line is read next, from its own place.
    state.offsets[state.at] += last.length - rest.length;
    state.lines[state.at] = rest;
  }
  return true;
}
