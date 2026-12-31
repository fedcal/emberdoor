/**
 * Just enough XML to read a report of tests, and nothing that a hostile one could use. Node standard library only.
 *
 *   walkXml(text, { open(name, attributes), close(name) }) -> null | why it cannot be read
 *
 * A document type is refused, so nobody can define an entity, and no file and no address is ever opened. Text
 * between the tags is skipped: it holds what the tests printed, and nobody here needs it. A file that ends in the
 * middle is not a report: a run that was killed must not look like a short good one.
 */
const NAME = '[A-Za-z_][A-Za-z0-9_.:-]*';
const TAG = new RegExp(`<(/?)(${NAME})((?:\\s+${NAME}\\s*=\\s*(?:"[^"<]*"|'[^'<]*'))*)\\s*(/?)>`, 'y');
const ATTRIBUTE = new RegExp(`(${NAME})\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'g');
const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const MAX_DEPTH = 64;

const decode = (s) => s.replace(/&(?:#(\d{1,7})|#x([0-9a-fA-F]{1,6})|([a-z]+));/g, (all, dec, hex, name) => {
  if (name) return ENTITIES[name] ?? all;
  const code = dec ? Number(dec) : parseInt(hex, 16);
  return code <= 0x10ffff ? String.fromCodePoint(code) : all;
});
const attributesOf = (text) => Object.fromEntries([...text.matchAll(ATTRIBUTE)].map((m) => [m[1], decode(m[2] ?? m[3])]));

/** What is skipped whole: [how it begins, how it ends]. */
const SKIPPED = [['<!--', '-->'], ['<![CDATA[', ']]>'], ['<?', '?>']];

export function walkXml(source, { open, close }) {
  const text = source.replace(/^\ufeff/, '');
  const inside = [];
  let seen = false;
  for (let at = text.indexOf('<'); at !== -1; at = text.indexOf('<', at)) {
    const skipped = SKIPPED.find(([begins]) => text.startsWith(begins, at));
    if (skipped) {
      const end = text.indexOf(skipped[1], at + skipped[0].length);
      if (end === -1) return 'it ends in the middle';
      at = end + skipped[1].length;
      continue;
    }
    if (text.startsWith('<!', at)) return 'it has a document type, which is not read';
    TAG.lastIndex = at;
    const m = TAG.exec(text);
    if (!m) return 'it is not well-formed XML';
    at = TAG.lastIndex;
    const [, ends, name, attributes, empty] = m;
    if (ends) {
      if (inside.pop() !== name) return 'its tags do not match';
      close(name);
      continue;
    }
    if (!inside.length && seen) return 'it has more than one document';
    seen = true;
    open(name, attributesOf(attributes));
    if (empty) close(name); else inside.push(name);
    if (inside.length > MAX_DEPTH) return `it is nested deeper than ${MAX_DEPTH} levels`;
  }
  if (inside.length) return 'it ends in the middle';
  return seen ? null : 'it holds no XML';
}
