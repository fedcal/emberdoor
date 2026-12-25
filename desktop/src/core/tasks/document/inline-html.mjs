/** A `<` in Markdown: an address in angle brackets, a comment, a tag that is left out, or only a sign. */
import { decoded, destination } from './links.mjs';
import { ALONE, attribute, KNOWN, tagAt, WITH_CONTENT } from './tags.mjs';

const AUTOLINK = /<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*)>/y;
const EMAIL = /<([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,8})>/y;
const SHAPES = [[AUTOLINK, (found) => found], [EMAIL, (found) => `mailto:${found}`]];

function angled(state, at) {
  for (const [shape, to] of SHAPES) {
    shape.lastIndex = at;
    const found = shape.exec(state.text);
    if (!found) continue;
    state.tokens.push({ k: 'open', link: destination(to(found[1])) }, { k: 'text', v: found[1] }, { k: 'close' });
    return at + found[0].length;
  }
  return -1;
}

/** The place after what closes the element, or after its opening tag when nothing does: then its words are shown. */
function skipped(state, tag) {
  const end = state.find(`</${tag.name}`, tag.end);
  const after = end === -1 ? -1 : state.text.indexOf('>', end);
  return after === -1 ? tag.end : after + 1;
}

function element(state, tag) {
  const { name, closing } = tag;
  if (WITH_CONTENT.has(name)) {
    state.left.active += 1;
    return closing || tag.attributes.endsWith('/') ? tag.end : skipped(state, tag);
  }
  if (ALONE.has(name)) state.left.active += 1;
  else if (name === 'img') {
    state.left.images += 1;
    state.tokens.push({ k: 'text', v: decoded(attribute(tag.attributes, 'alt') ?? '').replaceAll('\n', ' ') });
  } else if (name === 'br') state.tokens.push({ k: 'break' });
  else if (!closing) state.left.html += 1;
  return tag.end;
}

export function inlineHtml(state, at) {
  const linkEnd = angled(state, at);
  if (linkEnd !== -1) return linkEnd;
  if (state.text.startsWith('<!--', at)) {
    const end = state.find('-->', at + 4);
    if (end !== -1) { state.left.comments += 1; return end + 3; }
  }
  const tag = tagAt(state.text, at);
  if (tag && KNOWN.has(tag.name)) return element(state, tag);
  state.tokens.push({ k: 'text', v: '<' });
  return at + 1;
}
