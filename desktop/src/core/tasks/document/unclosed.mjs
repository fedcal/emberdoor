/**
 * What a Markdown text opens and never closes, of the things after which a platform that reads HTML hides the rest, or shows it as
 * something else. The reader shows all of it as words, so nobody would see that on the platform it is gone.
 *
 * It uses the pieces of the reader, which say what is a word, code or a comment. It is careful on one side only: what may open counts,
 * also where it is code for the reader but inside a block of HTML for a platform, and what closes counts only where nothing is in doubt.
 * So a harmless text can be named, and then its line says what to put between backticks.
 */
import { linesOf } from './lines.mjs';

/** Elements after which the rest is not drawn, is folded away, or is drawn as it is written. */
const NAMES = ['pre', 'script', 'details', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'plaintext', 'select', 'template', 'svg', 'math'];
/** In these every tag but their own end is a word. */
const OF_WORDS = ['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'plaintext'];

const OPENS = new RegExp(`<!--|<\\?|<!\\[CDATA\\[|<![a-z]|<(${NAMES.join('|')})(?![\\w-])`, 'gi');
const CLOSES = new RegExp(`</(${NAMES.join('|')})(?:[ \\t][^<>]*)?>`, 'gi');
const BEFORE_BLOCK = /^(?:[ \t>]|[-*+][ \t]|\d{1,9}[.)][ \t])*/;
const BLANK = /^[ \t>]*$/;
const GAP = /(?:\r\n?|\n)[ \t>]*(?:\r\n?|\n)/g;
/** How a block of HTML begins, and what ends it, as CommonMark says it. The last form ends at an empty line. */
const HTML_BLOCKS = [
  { form: /^<(?:pre|script|style|textarea)(?=[\s>]|$)/i, end: /<\/(?:pre|script|style|textarea)>/i }, { form: /^<!--/, end: /-->/ }, { form: /^<\?/, end: /\?>/ },
  { form: /^<!\[CDATA\[/, end: /\]\]>/ }, { form: /^<![a-z]/i, end: />/ }, { form: /^<\/?[a-z][a-z0-9-]*(?=[\s/>]|$)/i, end: null },
];

/** The range that holds a place, of ranges in order that do not overlap, or undefined. */
function finder(ranges) {
  return (at) => {
    let [low, high] = [0, ranges.length - 1];
    while (low <= high) {
      const middle = (low + high) >> 1;
      const { from, to } = ranges[middle];
      if (at < from) high = middle - 1;
      else if (at >= to) low = middle + 1;
      else return ranges[middle];
    }
    return undefined;
  };
}

/** Where `form` is next, for places that are asked in order: each part of the text is looked at once. */
function nextOf(source, form) {
  let next = -1;
  return (at) => {
    if (next < at) { form.lastIndex = at; next = form.exec(source)?.index ?? source.length; }
    return next;
  };
}

/** The words, each with whether it is code and in which cell of a table it is; the comments; and the places after a backslash. */
function sorted(pieces, source) {
  const [words, comments, escaped] = [[], [], new Set()];
  let [block, ticks] = [null, 0];
  pieces.forEach(({ as, from, to, type }, i) => {
    if (as === 'block') { block = { type, i }; ticks = 0; }
    if (as === 'tick') ticks += 1;
    if (as === 'escape') escaped.add(to);
    if (as === 'same') words.push({ from, to, isCode: block?.type === 'code' || ticks % 2 === 1, cell: block?.type === 'cell' ? block.i : null });
    if (as === 'left' && source.startsWith('<!--', from)) comments.push({ from, to });
  });
  return { wordAt: finder(words), commentAt: finder(comments), escaped };
}

/** Where a platform passes the lines on as HTML and reads no Markdown in them: `{ from, to, end }`. */
function htmlBlocks(source, wordAt) {
  const blocks = [];
  let open = null;
  for (const { text, at } of linesOf(source)) {
    let rest = text;
    if (!open) {
      const start = BEFORE_BLOCK.exec(text)[0].length;
      rest = text.slice(start);
      const kind = rest[0] === '<' && !wordAt(at + start)?.isCode && HTML_BLOCKS.find(({ form }) => form.test(rest));
      if (!kind) continue;
      open = { from: at + start, end: kind.end };
    }
    if (open.end ? open.end.test(rest) : BLANK.test(rest)) { blocks.push({ ...open, to: at + text.length }); open = null; }
  }
  return open ? [...blocks, { ...open, to: source.length }] : blocks;
}

/** The tags that begin something, whole with what is in their quotes: an end in there is a value. One that does not end goes on to an empty line. */
function tagsIn(source, isLive, blockAt) {
  const [start, value, gapAfter] = [/<[a-z][^\s"'>/]*/gi, /"[^"]*"|'[^']*'|[^"'>]+|[>"']/g, nextOf(source, new RegExp(GAP))];
  const tags = [];
  for (let found = start.exec(source); found; found = start.exec(source)) {
    if (!isLive(found.index)) continue;
    const most = blockAt(found.index)?.to ?? gapAfter(found.index);
    value.lastIndex = start.lastIndex;
    let part = value.exec(source);
    while (part && part.index < most && !/^["'>]$/.test(part[0])) part = value.exec(source);
    const to = part?.[0] === '>' && part.index < most ? value.lastIndex : Math.max(most, start.lastIndex);
    tags.push({ from: found.index + 1, to });
    start.lastIndex = to;
  }
  return tags;
}

/** The place up to which a comment of the reader hides what is in it in a browser too: sometimes it ends sooner, and sometimes never. */
function endOfComment(source, { from, to }, blockAt) {
  const block = blockAt(from);
  const text = source.slice(from, to);
  const isCut = block !== undefined && block.from < from && block.end === null && text.search(GAP) !== -1;
  return isCut ? from : from + (/^<!--(?:-?>|[^]*?--!?>)/.exec(text)?.[0].length ?? text.length);
}

function opensIn(source, { wordAt, commentAt, escaped, blockAt }) {
  let last = { comment: null, end: 0 };
  const isHidden = (comment, at) => {
    if (last.comment !== comment) last = { comment, end: endOfComment(source, comment, blockAt) };
    return at < last.end || (last.end === comment.from && at > comment.from);
  };
  return [...source.matchAll(OPENS)].flatMap(({ 0: sign, 1: name, index: at }) => {
    const [word, comment, block] = [wordAt(at), commentAt(at), blockAt(at)];
    const isWords = !comment && !block && (!word || word.isCode || escaped.has(at));
    if (isWords || (comment && isHidden(comment, at))) return [];
    const said = name ? `<${name.toLowerCase()}>` : sign === '<!--' ? sign : sign.slice(0, 2);
    return [{ at, sign: said, name: name?.toLowerCase() ?? null, cell: word?.cell ?? null, isBlock: block?.from === at && block.end !== null }];
  });
}

/** The ends that nobody can take for something else. */
function closesIn(source, { wordAt, escaped }, tagAt) {
  return [...source.matchAll(CLOSES)].flatMap(({ 0: text, 1: name, index: at }) => {
    const word = wordAt(at);
    const isSure = word && !word.isCode && at + text.length <= word.to && !escaped.has(at) && !tagAt(at);
    return isSure ? [{ at, closes: name.toLowerCase(), cell: word.cell, isPlain: text.length === name.length + 3 }] : [];
  });
}

/** Those that are not elements: a comment that the reader left as words never ends, and the others have to end before an empty line. */
function endedIn(source) {
  const [gap, ...ends] = [new RegExp(GAP), /\?>/g, /\]\]>/g, />/g].map((form) => nextOf(source, form));
  return ({ sign, at }) => {
    if (sign === '<!--') return false;
    const [question, data, other] = ends;
    const end = sign === '<?' ? question(at) : source.startsWith('<![', at) ? data(at) : other(at);
    return end < gap(at);
  };
}

/** Those that no end closes. An end closes the last one of its name, and what is in a cell of a table stays in it. */
function leftOpen(all, isEnded) {
  const [open, never] = [new Map(), []];
  let words = null;
  for (const one of all) {
    const key = `${one.closes ?? one.name} ${one.cell}`;
    const mine = open.get(key) ?? [];
    if (one.closes) {
      if ((words !== null && words !== one.closes) || mine.length === 0 || one.closes === 'plaintext' || (mine.at(-1).isBlock && !one.isPlain)) continue;
      mine.pop();
      words = null;
    } else if (one.name) {
      open.set(key, mine);
      mine.push(one);
      if (OF_WORDS.includes(one.name)) words ??= one.name;
    } else if (!isEnded(one)) never.push(one);
  }
  return [...never, ...[...open.values()].flat()].sort((one, other) => one.at - other.at);
}

/** The first of each thing that is opened and never closed, in the order of the text: `{ sign, line }`, with a sign of a closed list. */
export function unclosedIn(source, pieces) {
  if (source.search(OPENS) === -1) return [];
  const { wordAt, commentAt, escaped } = sorted(pieces, source);
  const blockAt = finder(htmlBlocks(source, wordAt));
  const opens = opensIn(source, { wordAt, commentAt, escaped, blockAt });
  if (opens.length === 0) return [];
  const isLive = (at) => !commentAt(at) && (blockAt(at) !== undefined || (wordAt(at)?.isCode === false && !escaped.has(at)));
  const closes = closesIn(source, { wordAt, escaped }, finder(tagsIn(source, isLive, blockAt)));
  const first = new Map();
  for (const { sign, at } of leftOpen([...opens, ...closes].sort((one, other) => one.at - other.at), endedIn(source))) if (!first.has(sign)) first.set(sign, at);
  return [...first].map(([sign, at]) => ({ sign, line: linesOf(source.slice(0, at)).length }));
}
