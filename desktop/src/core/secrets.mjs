/**
 * What looks like a credential. A second barrier, after the form of each field: a help, not a guarantee.
 */
/**
 * Shapes that a platform gives to its credentials, and to nothing else. Each reads a text once, however long: a signed
 * token is looked for from its first dot, because one that starts at each `eyJ` reads `eyJ-eyJ-eyJ-` over and over. What
 * comes before that dot names the algorithm, and is no secret.
 */
const TOKEN_SHAPES = [
  /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bgl(?:pat|dt|ptt|rt|soat)-[\w-]{16,}/, /\bx(?:ox[a-z]|app)-[\w-]{10,}/,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, /\bsk-[\w-]{20,}/, /\b[rs]k_(?:live|test)_\w{10,}/, /\bAIza[\w-]{30,}/, /\bnpm_\w{20,}/, /\bhv[sbr]\.[\w-]{20,}/,
  /\bATATT[\w=-]{20,}/, /-----BEGIN [A-Z ]*PRIVATE KEY/, /(?<=\beyJ[\w-]{6,})\.eyJ[\w-]{6,}\.[\w-]{6,}/, /:\/\/[^\s/:@]+:[^\s/@]+@/,
];
const SECRET_SHAPES = [
  ...TOKEN_SHAPES, /\b(?:Bearer|Basic) +\S{8,}/i,
  /\b(?:access_token|token|sig|signature|password|secret|api_?key)=\S/i, /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/i,
];

/** Only the shapes of a platform: for a text that is long and mixed by its nature, or that nobody typed in this app. */
export const looksLikeToken = (text) => TOKEN_SHAPES.some((shape) => shape.test(String(text)));
/** The same text with each of them covered. */
export const withoutTokens = (text, cover) => TOKEN_SHAPES.reduce((rest, shape) => rest.replace(new RegExp(shape.source, `${shape.flags}g`), cover), text);
const LONG_RUN = /[A-Za-z0-9+/=]{16,}/g;
const MIXED = 3;

/** Long, with no separator, and going back and forth between letters and digits: generated, not written. */
const looksGenerated = (text) => (text.match(LONG_RUN) ?? []).some((run) => run.split('/').some((part) => part.length >= 16 && (part.match(/[A-Za-z](?=\d)|\d(?=[A-Za-z])/g) ?? []).length >= MIXED));

export const looksLikeSecret = (text) => SECRET_SHAPES.some((shape) => shape.test(String(text))) || looksGenerated(String(text));

/** Addresses that let whoever knows them post a message or read a file. */
const SECRET_HOSTS = /(?:^|\.)(?:hooks\.slack\.com|webhook\.office\.com|logic\.azure\.com|hooks\.zapier\.com)$/i;
const SECRET_PATH = /\/webhooks?\//i;

export const isSecretAddress = (url) => Boolean(url.username || url.password) || SECRET_HOSTS.test(url.hostname) || SECRET_PATH.test(url.pathname);

export const COVER = '•••';
/** A user or a password before the site, also where a slash in it makes the text no address. The limit keeps a long text quick to read. */
export const namesAUser = (text) => /:\/\/[^\s@]{0,500}@/.test(text);

/**
 * What may be shown of an address, `{ text, covered }`: its site alone when it has a user, a password, a query, what
 * follows `#`, or something that works as a password; and nothing of it when no site can be read out of it. A path can be
 * the credential, as in an invitation. The name of a site is often generated too, and is none.
 */
export function shownAddress(text) {
  const url = URL.canParse(text) ? new URL(text) : null;
  if (!url?.host) return /[@?#]/.test(text) || looksLikeSecret(text) ? { text: COVER, covered: true } : { text, covered: false };
  const whole = !(isSecretAddress(url) || url.search || url.hash || looksLikeSecret(url.pathname) || looksLikeToken(text) || looksLikeToken(url.href));
  if (whole) return { text, covered: false };
  return { text: looksLikeToken(url.host) ? COVER : `${url.protocol}//${url.host}`, covered: true };
}

/** What people call a credential, in the name of a value or in a comment. It covers too much rather than too little. */
const NAMED = /pass(?:word|wd|phrase|code)|pwd|secret|token|credential|key/i;
export const isNamedSecret = (name) => NAMED.test(name);
const SAID = new RegExp(`(?:${NAMED.source})\\w{0,40}["']?\\s{0,9}[:=]\\s{0,9}\\S`, 'i');
export const saysSecret = (text) => looksLikeSecret(text) || namesAUser(text) || SAID.test(text);
