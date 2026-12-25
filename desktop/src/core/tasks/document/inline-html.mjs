/** A `<` in Markdown: an address in angle brackets, a comment, a tag that is left out, or only a sign. */
import { leaveOut } from './ledger.mjs';
import { decoded, destination } from './links.mjs';
import { ALONE, apart, attribute, FLAGS, kindOfRest, KNOWN, nothingElse, QUIET, SEPARATE, tagAt, WITH_CONTENT } from './tags.mjs';

const AUTOLINK = /<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*)>/y;
const EMAIL = /<([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,8})>/y;
const SHAPES = [[AUTOLINK, (found) => found], [EMAIL, (found) => `mailto:${found}`]];

function angled(state, at) {
  for (const [shape, to] of SHAPES) {
    shape.lastIndex = at;
    const found = shape.exec(state.text);
    if (!found) continue;
    state.tokens.push({ k: 'open', link: destination(to(found[1])), written: found[1] }, { k: 'text', v: found[1] }, { k: 'close' });
    return at + found[0].length;
  }
  return -1;
}

/** The place after what closes the element, or after its opening tag when nothing does: then its words are shown. */
function skipped(state, tag) {
  const end = state.find(`</${tag.name}`, tag.end);
  const after = end === -1 ? -1 : state.find('>', end);
  return after === -1 ? tag.end : after + 1;
}

function removed(state, tag, at) {
  const whole = tag.closing || tag.attributes.endsWith('/') || !WITH_CONTENT.has(tag.name);
  const end = whole ? tag.end : skipped(state, tag);
  leaveOut(state.left, 'active', state.text.slice(at, end));
  if (!QUIET.has(tag.name)) apart(state.tokens);
  return end;
}

function picture(state, tag, at) {
  const words = decoded(attribute(tag.attributes, 'alt') ?? '').replaceAll('\n', ' ');
  if (words.trim() === '') apart(state.tokens);
  else state.tokens.push({ k: 'text', v: words });
  leaveOut(state.left, 'images', nothingElse(tag, 'alt') ? '' : state.text.slice(at, tag.end));
}

function element(state, tag, at) {
  const { name, closing } = tag;
  if (WITH_CONTENT.has(name) || ALONE.has(name)) return removed(state, tag, at);
  if (name === 'img') { picture(state, tag, at); return tag.end; }
  const plain = nothingElse(tag);
  if (!plain) leaveOut(state.left, kindOfRest(tag), state.text.slice(at, tag.end));
  if (SEPARATE.has(name)) apart(state.tokens);
  if (Object.hasOwn(FLAGS, name)) state.tokens.push({ k: closing ? 'off' : 'on', f: FLAGS[name] });
  else if (name === 'br') state.tokens.push({ k: 'break' });
  else if (name === 'q') state.tokens.push({ k: 'text', v: closing ? '”' : '“' });
  else if (plain && !closing) state.left.html += 1;
  return tag.end;
}

export function inlineHtml(state, at) {
  const linkEnd = angled(state, at);
  if (linkEnd !== -1) return linkEnd;
  if (state.text.startsWith('<!--', at)) {
    const end = state.find('-->', at + 4);
    if (end !== -1) { leaveOut(state.left, 'comments', state.text.slice(at, end + 3)); return end + 3; }
  }
  const tag = tagAt(state.text, at);
  if (tag && KNOWN.has(tag.name)) return element(state, tag, at);
  state.tokens.push({ k: 'text', v: '<' });
  return at + 1;
}
