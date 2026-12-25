/**
 * Whether the words of a link name another place than the one it goes to. One pure function, that knows nothing of the
 * parser: the parser says with it which links differ, and the check asks it again about what the page shows.
 */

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
