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
const SIGN_OR_REFERENCE = /\\([!-/:-@[-`{-~])|&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]*);/g;
/**
 * An address as written in Markdown: its escapes and entities are read before anything judges it, each once and in
 * one pass, or the sign that an escape leaves would begin an entity.
 */
export const written = (text) => text.replace(SIGN_OR_REFERENCE, (_, sign, name) => sign ?? entity(name));

/** A bracket of a link in an address with nothing around it, or behind it before the next space. */
const GLUED = new RegExp(`^[^\\s<]{0,${LONGEST_ADDRESS}}?\\[`);
const isBracket = (closed) => closed.endsWith(')') || closed.endsWith(']');

/**
 * Whether every reader takes these characters of the source for the same address. `closed` is what ends the link: `)`
 * or `]` after brackets, `>`, or nothing for a bare address. In brackets a reference must be one that is known here.
 * Without them there may be none, for only some readers read it, and a bare address may touch no bracket, for they do
 * not agree on where it ends.
 */
export function isCertain(source, { from, to }, closed) {
  const inBrackets = isBracket(closed);
  if (closed === '' && (source.slice(from, to).includes(']') || GLUED.test(source.slice(from, to + LONGEST_ADDRESS)))) return false;
  // A bare address may have lost the `;` at its end.
  for (const [, , name] of source.slice(from, inBrackets ? to : to + 1).matchAll(SIGN_OR_REFERENCE)) {
    if (name !== undefined && (!inBrackets || entity(name) === `&${name};`)) return false;
  }
  return true;
}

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
