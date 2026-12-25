/**
 * Where a link goes. A list of what may be opened, not of what may not: `web` and `mail` are the only kinds a page
 * may hand to the system; `heading` and `project` stay inside the app; everything else is `refused`.
 * The address of a `web` link is the one that would be opened, as the URL standard writes it.
 */
import { hidesSomething, visible } from '../../plain.mjs';

export const LONGEST_ADDRESS = 2048;
const SCHEME = /^([A-Za-z][A-Za-z0-9+.-]*):/;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', colon: ':', sol: '/', period: '.', num: '#', lpar: '(', rpar: ')', tab: '\t', newline: '\n', hellip: '…', mdash: '—', ndash: '–', copy: '©', rarr: '→', larr: '←', times: '×' };
export const ENTITY = /&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z]{2,8});/y;

export function entity(name) {
  if (name[0] !== '#') return Object.hasOwn(NAMED, name.toLowerCase()) ? NAMED[name.toLowerCase()] : `&${name};`;
  const code = /^#[xX]/.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : `&${name};`;
}

export const decoded = (text) => text.replace(new RegExp(ENTITY.source, 'g'), (_, name) => entity(name));
/** An address as written in Markdown: its escapes and entities are read before anything judges it. */
export const written = (text) => decoded(text.replace(/\\([!-/:-@[-`{-~])/g, '$1'));

const refused = (address) => ({ kind: 'refused', address: visible(address.slice(0, LONGEST_ADDRESS)) });

function web(address) {
  if (!/^https?:\/\//i.test(address)) return refused(address);
  try {
    const url = new URL(address);
    // A name before the host makes one site look like another.
    if (url.username || url.password || url.href.length > LONGEST_ADDRESS) return refused(address);
    return { kind: 'web', address: url.href, host: url.host };
  } catch {
    return refused(address);
  }
}

export function destination(address) {
  if (address === '' || address.length > LONGEST_ADDRESS || hidesSomething(address) || /\s/.test(address)) return refused(address);
  if (address.startsWith('#')) return { kind: 'heading', address };
  const scheme = SCHEME.exec(address)?.[1].toLowerCase();
  if (scheme === 'http' || scheme === 'https') return web(address);
  if (scheme === 'mailto') return { kind: 'mail', address };
  if (scheme || address.startsWith('/') || address.includes('\\')) return refused(address);
  return { kind: 'project', address };
}

/** Every sign that is in no address of a site parts two words: quotes of any kind, dashes, arrows, `=`. */
const BETWEEN = /[^\p{L}\p{M}\p{N}.\-:/@_%]+/u;
const LABEL = /^[\p{L}\p{N}-]+$/u;
/** A name of a file, which also looks like a site. */
const FILE = /\.(?:md|txt|json|mjs|js|ts|yml|yaml|html?|pdf|png)$/i;

const isSite = (labels) => labels.length > 1 && labels.every((label) => LABEL.test(label))
  && (/^(?:\p{L}{2,}|xn--.+)$/u.test(labels.at(-1)) || (labels.length === 4 && labels.every((label) => /^\d{1,3}$/.test(label))));

/** The place one word names: `{ host, mail?, scheme }`, or nothing when it is only a word. */
function placeIn(word) {
  const scheme = /^(?:https?:\/\/|mailto:)/i.exec(word)?.[0] ?? '';
  const front = word.slice(scheme.length, scheme.length + 300).split(/[/?#]/, 1)[0];
  const at = front.lastIndexOf('@');
  let host = front.slice(at + 1).replace(/:\d*$/, '');
  while (host.endsWith('.') || host.endsWith(':')) host = host.slice(0, -1);
  // `site:bank.example` names the place after the colon.
  host = host.slice(host.lastIndexOf(':') + 1);
  if (!(isSite(host.split('.')) || /^localhost:\d/i.test(front) || (scheme && host !== ''))) return null;
  return { host, scheme, mail: at > 0 ? `${front.slice(0, at)}@${host}`.toLowerCase() : null, bare: word === host };
}

const siteOf = (host) => {
  try {
    return new URL(`http://${host}`).hostname.replace(/^www\./, '');
  } catch {
    return host;
  }
};

function isElsewhere(place, link) {
  if (link.kind === 'mail') {
    const to = link.address.slice('mailto:'.length).split('?', 1)[0].toLowerCase();
    return place.mail ? place.mail !== to : siteOf(place.host) !== siteOf(to.slice(to.lastIndexOf('@') + 1));
  }
  if (link.kind !== 'web') return place.scheme !== '';
  if (place.bare && FILE.test(place.host) && new URL(link.address).pathname.endsWith(`/${place.host}`)) return false;
  return siteOf(place.host) !== siteOf(new URL(link.address).hostname);
}

/**
 * A link whose words name another place than the one it goes to, wherever in the words. Help for the reader, not a
 * guarantee.
 */
export function namesAnother(words, link) {
  // Words that are the address itself name no other place, whatever its query holds.
  if (words === link.address) return false;
  return words.split(BETWEEN).some((word) => {
    const place = word.includes('.') || word.includes(':') ? placeIn(word) : null;
    return place !== null && isElsewhere(place, link);
  });
}
