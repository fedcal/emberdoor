/**
 * The one door through which text of a scanned file reaches the inventory: a name leaves only when
 * it has the shape of an identifier and does not look like a piece of a value. Nothing is redacted
 * later, because nothing else is taken. Pure; no I/O.
 */
import { SECRETS } from '../secrets.mjs';

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]{0,99}$/;
const PACKAGE = /^(?:@[A-Za-z0-9._-]{1,100}\/)?[A-Za-z0-9_][A-Za-z0-9._-]{0,100}$/;
const SCRIPT = /^[A-Za-z][A-Za-z0-9:._-]{0,60}$/;

const credential = (s) => SECRETS.some((x) => x.re.test(s));
/** A line of a key or a token that ends with `=` reads as a name with an empty value. */
const encoded = (s) => s.length >= 20 && !s.includes('_') && /[a-z]/.test(s) && /[A-Z0-9]/.test(s);

export const variableName = (s) => (IDENTIFIER.test(s) && !encoded(s) && !credential(s) ? s : null);
export const packageName = (s) => (typeof s === 'string' && PACKAGE.test(s) && !credential(s) ? s : null);
export const scriptName = (s) => (SCRIPT.test(s) && !credential(s) ? s : null);

/** Capitals, digits and underscores, or small letters with an underscore: how variables are written. */
const usual = (s) => (/^[A-Z0-9_]+$/.test(s) ? !(s.length >= 8 && /\d/.test(s) && !s.includes('_')) : /^[a-z0-9_]+$/.test(s) && s.includes('_'));
const mixed = (s) => /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s);

/** A name with a value after it, in a declaration. */
export const declaredName = (s) => (mixed(s) ? null : variableName(s));
/** A name with nothing after it: the last line of a pasted key looks the same, so it has to be a usual one. */
export const bareName = (s) => (usual(s) ? variableName(s) : null);
