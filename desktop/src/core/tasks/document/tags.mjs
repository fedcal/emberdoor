/** The HTML that is recognised, so that it can be left out. A name that is not here is text, and is shown. */
export const WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'applet', 'frameset', 'noframes', 'noscript', 'template', 'svg', 'math', 'form', 'textarea', 'select', 'button', 'video', 'audio', 'canvas', 'title']);
export const ALONE = new Set(['embed', 'input', 'frame', 'link', 'meta', 'base', 'source', 'track', 'area']);
export const KNOWN = new Set([...WITH_CONTENT, ...ALONE, ...'a abbr acronym address article aside b bdi bdo big blink blockquote body br caption center cite code col colgroup data dd del details dfn dialog dir div dl dt em fieldset figcaption figure font footer h1 h2 h3 h4 h5 h6 head header hgroup hr html i img ins kbd label legend li main map mark marquee menu meter nav ol optgroup option output p param picture plaintext pre progress q rp rt ruby s samp section small span strike strong sub summary sup table tbody td tfoot th thead time tr tt u ul var wbr xmp'.split(' ')]);
/** The elements that a browser sets apart from the words around them. */
export const SEPARATE = new Set('address article aside blockquote body caption center dd details dialog dir div dl dt fieldset figcaption figure footer h1 h2 h3 h4 h5 h6 head header hgroup hr html legend li main menu nav ol optgroup option p plaintext pre section summary table tbody td tfoot th thead tr ul xmp'.split(' '));
/** Of those that are left out, the ones a browser draws nothing for: all the others set their neighbours apart. */
export const QUIET = new Set(['script', 'style', 'template', 'meta', 'link', 'base', 'source', 'track', 'area']);

/** A space between the words gathered so far and what comes next, if there is none. */
export function apart(tokens) {
  const last = tokens.at(-1);
  if (last && !(last.k === 'text' && last.v.endsWith(' '))) tokens.push({ k: 'text', v: ' ' });
}

/** What a tag says about its words, and that is kept as a mark of the text. */
export const FLAGS = { strong: 'strong', b: 'strong', em: 'emphasis', i: 'emphasis', del: 'struck', s: 'struck', strike: 'struck', sup: 'raised', sub: 'lowered', ins: 'inserted' };

const PLAIN = /^\s*\/?$/;
const only = (name) => new RegExp(`^\\s*(?:${name}\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s"'=]+))?\\s*/?$`, 'i');
const USED = { href: only('href'), alt: only('alt'), start: only('start') };

/** Whether a tag holds its name and nothing else, or one attribute that the tree keeps. */
export const nothingElse = (tag, used) => (used ? USED[used] : PLAIN).test(tag.attributes);
/** The kind of what is lost with a tag that holds more. */
export const kindOfRest = (tag) => (/(?:^|\s)title\s*=/i.test(tag.attributes) ? 'asides' : 'html');

const TAG = /<(\/?)([A-Za-z][A-Za-z0-9-]{0,30})(?=[\s/>])((?:[^<>"']|"[^"<]*"|'[^'<]*')*)>/y;
/** A tag longer than this is read as text: the search for its end has a limit, whatever follows. */
const LONGEST_TAG = 4096;

export function tagAt(text, at) {
  TAG.lastIndex = 0;
  const found = TAG.exec(text.slice(at, at + LONGEST_TAG));
  if (!found) return null;
  const [whole, slash, name, attributes] = found;
  return { closing: slash === '/', name: name.toLowerCase(), attributes, end: at + whole.length };
}

export function attribute(attributes, name) {
  const each = /([^\s"'=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g;
  for (const [, key, double, single, bare] of attributes.matchAll(each)) if (key.toLowerCase() === name) return double ?? single ?? bare ?? '';
  return null;
}

/**
 * Finds what closes, and remembers the answer while it holds: a thousand openings with one end far away, or with
 * none, look for it once. `lower` is the text in small letters.
 */
export function closer(lower) {
  const last = new Map();
  return (end, from) => {
    const known = last.get(end);
    if (known && from >= known.from && (known.at === -1 || from <= known.at)) return known.at;
    const at = lower.indexOf(end, from);
    last.set(end, { from, at });
    return at;
  };
}

/** Small letters of the same length, so that a place in one is the same place in the other. */
export const lowered = (text) => text.replace(/[A-Z]+/g, (some) => some.toLowerCase());
