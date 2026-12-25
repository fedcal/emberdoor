/**
 * Where a link leads, worked out again from the characters of the source that say it: its kind, its address and its
 * site, which decide what may be opened, and whether its words name another place.
 */
import { hidesSomething, visible } from '../../../plain.mjs';
import { namesAnother } from '../elsewhere.mjs';
import { meaning } from './grammar.mjs';
import { must } from './rules.mjs';

const LONGEST = 2048;

/** An address with its escapes and its entities read, from left to right and each once. */
const readAs = (characters) => characters.replace(/\\[!-/:-@[-`{-~]|&(?:#\d{1,7}|#[xX][\da-fA-F]{1,6}|[A-Za-z]{2,8});/g, (one) => (one[0] === '\\' ? one[1] : meaning(one) ?? one));

/** The address that these characters are, by the sign the link begins with: `[`, `<`, or none for a bare address. */
function addressOf(characters, sign) {
  if (sign === '[') return readAs(characters);
  if (sign === '<') return /^[a-z][a-z\d+.-]{1,31}:/i.test(characters) ? characters : `mailto:${characters}`;
  return characters.startsWith('www.') ? `http://${characters}` : characters;
}

function siteAt(address) {
  try {
    const { href, host, username, password } = new URL(address);
    return /^https?:\/\//i.test(address) && username + password === '' && href.length <= LONGEST ? { kind: 'web', address: href, host } : null;
  } catch {
    return null;
  }
}

/** Only these four kinds are more than words, and only the first two may leave the app. */
function goesTo(address) {
  const refused = { kind: 'refused', address: visible(address.slice(0, LONGEST)) };
  if (address === '' || address.length > LONGEST || /\s/.test(address) || hidesSomething(address)) return refused;
  if (address[0] === '#') return { kind: 'heading', address };
  const [scheme] = /^[a-z][a-z\d+.-]*:/i.exec(address) ?? [''];
  if (/^https?:$/i.test(scheme)) return siteAt(address) ?? refused;
  if (/^mailto:$/i.test(scheme)) return { kind: 'mail', address };
  return scheme === '' && address[0] !== '/' && !address.includes('\\') ? { kind: 'project', address } : refused;
}

/** Whether the piece left out that holds these places is there. They are in order, so the search halves them. */
function isListed(gone, { from, to }) {
  let [low, high] = [0, gone.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (gone[middle].to < to) low = middle + 1;
    else high = middle;
  }
  return low < gone.length && gone[low].from <= from && gone[low].to >= to;
}

/** The characters are in sight: in the address that is drawn, when they are its `own`, or as words that are an address without brackets. */
function inSight({ to, shown, own, sign }, characters, link) {
  return to.from === shown.from && to.to === shown.to && (own ? link.address.toLowerCase().includes(characters.toLowerCase()) : sign !== '[');
}

/** `spot` says where the source has the address; `gone` are the pieces left out; `link` is the node that is drawn. */
export function leads(state, spot, link) {
  const { to, own, sign } = spot;
  if (!must(state, 'link-target', Boolean(to))) return;
  const characters = state.source.slice(to.from, to.to);
  must(state, 'link-target', characters === '' || inSight(spot, characters, link) || (!own && isListed(state.gone, to)));
  const wanted = goesTo(addressOf(characters, sign));
  const { type, children, differs, ...rest } = link;
  must(state, 'link-goes', Object.keys(rest).length === Object.keys(wanted).length && Object.keys(wanted).every((key) => rest[key] === wanted[key]));
  const words = children.map((node) => node.text ?? ' ').join('');
  must(state, 'link-differs', differs === (namesAnother(words, wanted) ? true : undefined));
}
