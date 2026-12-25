/**
 * A `<` in Markdown: an address in angle brackets, a comment, the exact tag of a line break, or only a sign. Every
 * other tag is shown as it is written, so that the page and an agent that reads the file see the same words.
 */
import { destination } from './links.mjs';

const AUTOLINK = /<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*)>/y;
const EMAIL = /<([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,8})>/y;
const SHAPES = [[AUTOLINK, (found) => found], [EMAIL, (found) => `mailto:${found}`]];
const LINE_BREAK = /\x3cbr ?\/?>/iy;

function angled(state, at) {
  for (const [shape, to] of SHAPES) {
    shape.lastIndex = at;
    const found = shape.exec(state.text);
    if (!found) continue;
    const end = at + found[0].length;
    state.tokens.push(
      { k: 'open', i: at, j: at + 1, link: destination(to(found[1])), target: { from: state.at(at + 1), to: state.at(end - 1) } },
      { k: 'text', as: 'same', v: found[1], i: at + 1, j: end - 1 }, { k: 'close', i: end - 1, j: end },
    );
    return end;
  }
  return -1;
}

/** Two words with only a comment between them are set apart, or the page would make one of them. */
const parts = (text, at, end) => /\S/.test(text[at - 1] ?? ' ') && /\S/.test(text[end] ?? ' ');

export function angle(state, at) {
  const linkEnd = angled(state, at);
  if (linkEnd !== -1) return linkEnd;
  if (state.text.startsWith('<!--', at)) {
    const close = state.find('-->', at + 4);
    if (close !== -1) {
      state.tokens.push({ k: 'left', kind: 'comments', i: at, j: close + 3, apart: parts(state.text, at, close + 3) });
      return close + 3;
    }
  }
  LINE_BREAK.lastIndex = at;
  const found = LINE_BREAK.exec(state.text);
  const end = at + (found ? found[0].length : 1);
  state.tokens.push(found ? { k: 'break', i: at, j: end } : { k: 'text', as: 'same', v: '<', i: at, j: end });
  return end;
}
