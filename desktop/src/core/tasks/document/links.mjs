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
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd';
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

const SITE = /^\s*(https?:\/\/)?((?:[\p{L}\p{N}-]+\.)+\p{L}{2,})/u;
/** A link whose words name another place than the one it goes to. Help for the reader, not a guarantee. */
export function namesAnother(words, link) {
  const [, scheme, site] = SITE.exec(words.slice(0, 300)) ?? [];
  if (!site || (link.kind !== 'web' && !scheme)) return false;
  try {
    return new URL(`http://${site}`).host !== link.host;
  } catch {
    return true;
  }
}
