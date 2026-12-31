/**
 * Does SECURITY.md or SUPPORT.md say for how long a version is supported? Only a part with a known heading and something below
 * it counts. A sentence can say the opposite of the words in it ("Not even the latest release is supported"), so a sentence is
 * a question for a person. Node standard library only.
 */
import { isFilledIn } from './ims-documents.mjs';

const TITLE = /^(?:supported (?:versions?|releases?)|versions? supported|support (?:policy|period|window|lifecycle)|end of (?:life|support))$/i;
const SPEAKS = /\b(?:support(?:ed|s)?|end of life|(?:security|bug) ?(?:fix(?:es)?|updates?)|fix(?:es)? bugs?)\b/i;
const TIME = /\b(?:versions?|releases?|months?|years?|until|\d{4}-\d{2})\b/i;

/** The headings of a Markdown text, each with the text up to the next one: [{ title, body }]. */
function parts(text) {
  const plain = text.replace(/\r\n/g, '\n').replace(/<!--[\s\S]*?-->/g, '').replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, '').replace(/^([^\s#|>*-][^\n]*)\n(?:=+|-{3,})[ \t]*$/gm, '## $1');
  return plain.split(/^#{1,6}[ \t]+/m).slice(1).map((p) => { const [title, ...rest] = p.split('\n'); return { title: title.replace(/[ \t]*#*[ \t]*$/, ''), body: rest.join('\n').trim() }; });
}

/** 'said' for a part that says it, 'unclear' for a sentence that may, 'silent' for neither. */
export function supportIn(text) {
  if (parts(text).some((p) => TITLE.test(p.title) && isFilledIn(p.body))) return 'said';
  const prose = parts(`# x\n${text}`).map((p) => p.body).join('\n').split(/[.!?]\s|\n\s*\n/);
  return prose.some((s) => !/<[^<>\n]{3,}>/.test(s) && SPEAKS.test(s) && TIME.test(s)) ? 'unclear' : 'silent';
}
