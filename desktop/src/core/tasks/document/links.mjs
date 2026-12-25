/**
 * Where a link goes. A list of what may be opened, not of what may not: `web` and `mail` are the only kinds a page
 * may hand to the system; `heading` and `project` stay inside the app; everything else is `refused`.
 * The address of a `web` link is the one that would be opened, as the URL standard writes it.
 */
import { hidesSomething, visible } from '../../plain.mjs';
import { NAMED } from './entities.mjs';

export const LONGEST_ADDRESS = 2048;
const SCHEME = /^([A-Za-z][A-Za-z0-9+.-]*):/;
export const ENTITY = /&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z]{2,8});/y;

/** A name is read only with its own capitals: `&Gt;` is another sign than `&gt;`. */
export function entity(name) {
  if (name[0] !== '#') return Object.hasOwn(NAMED, name) ? NAMED[name] : `&${name};`;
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
