/**
 * Does SECURITY.md or SUPPORT.md say for how long a version is supported? Only a part with a known heading and something below
 * it counts. A sentence can say the opposite of the words in it ("Not even the latest release is supported"), so a sentence is
 * a question for a person. Node standard library only.
 */
import { isFilledIn } from './ims-documents.mjs';

const TITLE = /^(?:supported (?:versions?|releases?)|versions? supported|support (?:policy|period|window|lifecycle)|end of (?:life|support))$/i;
const SPEAKS = /\b(?:support(?:ed|s)?|end of life|(?:security|bug) ?(?:fix(?:es)?|updates?)|fix(?:es)? bugs?)\b/i;
const TIME = /\b(?:versions?|releases?|months?|years?|until|\d{4}-\d{2})\b/i;

/** Words of a decision that nobody took, wherever they stand, and the text of GitHub's empty template. */
const UNDECIDED = /\b(?:tb[acd]|todo|to be (?:decided|defined|determined|announced|confirmed)|not (?:been |yet )?(?:decided|defined|determined))\b|use this section to tell people about which versions/i;
/** Words that say nothing when they stand alone. */
const NOTHING = /^(?:n\/?a|not applicable|none|unknown|coming soon|[-–—?.…]*)$/i;
const isDecided = (body) => {
  const words = body.replace(/^#{1,6}[ \t].*$/gm, '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
  return isFilledIn(words) && !UNDECIDED.test(words) && !NOTHING.test(words.replace(/\.$/, ''));
};

/** The headings of a Markdown text, each with all that stands under it, lower headings too: [{ title, body }]. */
function parts(text) {
  const plain = text.replace(/\r\n/g, '\n').replace(/<!--[\s\S]*?-->/g, '').replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, '').replace(/^([^\s#|>*-][^\n]*)\n(=+|-{3,})[ \t]*$/gm, (_, title, line) => `${line[0] === '=' ? '#' : '##'} ${title}`);
  const heads = [...plain.matchAll(/^(#{1,6})[ \t]+(.*)$/gm)];
  return heads.map((h, i) => {
    const next = heads.slice(i + 1).find((o) => o[1].length <= h[1].length);
    return { title: h[2].replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''), body: plain.slice(h.index + h[0].length, next?.index).trim() };
  });
}

/** 'said' for a part that says it, 'unclear' for a sentence that may, 'silent' for neither. */
export function supportIn(text) {
  if (parts(text).some((p) => TITLE.test(p.title) && isDecided(p.body))) return 'said';
  const prose = parts(`# x\n${text}`).map((p) => p.body).join('\n').split(/[.!?]\s|\n\s*\n/);
  return prose.some((s) => isDecided(s) && SPEAKS.test(s) && TIME.test(s)) ? 'unclear' : 'silent';
}
