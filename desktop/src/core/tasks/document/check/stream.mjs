/**
 * What the page must draw, worked out from the characters of the source and the form of each piece, in the order of
 * the source. A piece that stands where its form cannot stand ends the check. The tree is not looked at here.
 */
import { visible } from '../../../plain.mjs';
import { BETWEEN, flagOf, FORMS, meaning, quotesIn } from './grammar.mjs';
import { FLAGS } from './drawn.mjs';

/** A piece that cannot be what it is said to be. */
export class Unproven extends Error {}
const must = (fine) => { if (!fine) throw new Unproven('unproven'); };

/**
 * The columns before a place in its line, with tabs up to the next fourth column: before the first sign of a quote,
 * between two signs, and after the last. One space after a sign is part of it. `isSign` tells a sign of a quote from
 * the end of a comment.
 */
function columnsOf(source, place, isSign = (at) => source[at] === '>') {
  let start = place;
  while (start > 0 && source[start - 1] !== '\n' && source[start - 1] !== '\r') start -= 1;
  let column = 0;
  const parts = [0];
  for (let at = start; at < place; at += 1) {
    const width = source[at] === '\t' ? 4 - (column % 4) : 1;
    column += width;
    if (isSign(at)) parts.push(0);
    else parts[parts.length - 1] += at > start && isSign(at - 1) && /[ \t]/.test(source[at]) ? width - 1 : width;
  }
  return parts;
}

/** The text gathered so far is one entry of the list. */
function settle(state) {
  const { gathered } = state;
  if (gathered === null) return;
  const raw = gathered.parts.join('');
  const text = gathered.k === 'lines' ? raw.split('\n').map((line) => visible(line.replaceAll('\t', '    '))).join('\n') : visible(raw);
  state.spots.push({ k: gathered.k, text, flags: gathered.flags });
  state.gathered = null;
}

function put(state, spot) {
  settle(state);
  state.spots.push(spot);
}

/** A text of the block that is open. No text goes on after what stands between blocks. */
function say(state, text) {
  must(state.block !== null && !state.parted && state.tail === '');
  must(!(state.near && /\S$/.test(state.last) && /^\S/.test(text)));
  const k = state.block.type === 'code' ? 'lines' : state.ticks > 0 ? 'code' : 'text';
  const flags = FLAGS.filter((flag) => state.on[flag] > 0).join();
  if (state.gathered && (state.gathered.k !== k || state.gathered.flags !== flags)) settle(state);
  state.gathered ??= { k, flags, parts: [] };
  state.gathered.parts.push(text);
  Object.assign(state, { near: false, last: text, fresh: false, marked: false });
}

function finished(state) {
  settle(state);
  must(state.link === null && state.ticks === 0 && state.pictures === 0 && FLAGS.every((flag) => state.on[flag] === 0));
}

/** A heading says where it is one: by the signs before it, or by the line under it. */
const headingShown = (state) => must(state.block?.type !== 'heading' || state.block.shown);
/** What a sign at the start of a line announced must have come. */
const nothingDue = (state) => must(state.hash === 0 && state.fence === null && !state.barred);

function block(state, piece) {
  finished(state);
  headingShown(state);
  must(state.block === null || state.parted);
  must(state.quotes <= piece.quotes);
  const heading = piece.type === 'heading';
  must(state.hash === 0 || (heading && piece.level === state.hash));
  must((state.fence === null || piece.type === 'code') && (!state.barred || piece.type === 'cell'));
  put(state, { k: 'block', type: piece.type, quotes: piece.quotes, ...(heading ? { level: piece.level } : {}), ...(piece.type === 'cell' ? { row: state.newLine ? 'next' : '' } : {}) });
  if (state.newLine) state.rowAt = state.spots.length - 1;
  state.block = { type: piece.type, quotes: piece.quotes, level: piece.level, shown: state.hash > 0, columns: state.fence?.columns ?? null, fence: state.fence?.signs ?? '', over: false };
  Object.assign(state, { parted: false, near: false, last: '', fresh: false, newLine: false, hash: 0, fence: null, barred: false, bars: 0 });
}

/**
 * No line of code begins further right than its block does: more would be an indent that nobody sees go. A line that
 * leaves out the last signs of a quote may use the columns that the first line has after them.
 */
function indentKept(state, piece, pad) {
  const parts = columnsOf(state.source, piece.to);
  state.block.columns ??= [...parts.slice(0, -1), parts.at(-1) - pad];
  const allowed = state.block.columns.slice(parts.length - 1).reduce((sum, one) => sum + one, 0);
  must(parts.at(-1) - pad <= allowed);
}

/** How a link or a picture ends goes by how its words did: `](` with `)`, `][` with `]`, and `<` with `>`. */
function ends(state, characters, sign) {
  if (state.tail !== '') must(characters.endsWith(state.tail) && !characters.startsWith(']('));
  else must(sign === '[' ? characters[0] === ']' : characters === { '<': '>', '': '' }[sign]);
  state.tail = '';
}

function linked(state, piece, characters) {
  must(state.link !== null);
  ends(state, characters, state.link.sign);
  settle(state);
  // A link with no words to see would hide its address.
  must(state.spots.slice(state.link.spot).some((spot) => /\S/.test(spot.text ?? '')));
  put(state, { k: 'end', to: piece.target, shown: state.link.address ?? { from: state.link.from, to: piece.from }, own: state.link.address !== null });
  state.link = null;
}

function item(state, number) {
  put(state, { k: 'item', number });
  state.alone = false;
}

/** Whether a sign of a quote stands in a line that still belongs to a block of code: there it is a word. */
function codeGoesOn(state, piece) {
  const { block: open } = state;
  return open?.type === 'code' && !open.over && state.quotes === open.quotes + 1 && columnsOf(state.source, piece.from).at(-1) >= (open.columns?.at(-1) ?? 0);
}

const between = (read) => (state, piece, characters) => { must(state.fresh); read?.(state, piece, characters); };
/** Characters that say nothing by themselves, inside the words of a block. */
const quiet = (state) => must(state.block !== null && !state.parted);

/** What each form means for the page. */
const READ = {
  space(state, piece, characters) {
    const ends = characters.match(/\r\n?|\n/g)?.length ?? 0;
    if (ends > 0) Object.assign(state, { fresh: true, newLine: true, alone: true, quotes: 0, signs: [], bars: 0 });
    // An empty line without its sign ends a quote, and the code in it.
    if (ends > 1 && state.block?.quotes > 0) state.block.over = true;
  },
  first: (state, piece) => must(piece.from === 0),
  quote: between((state, piece) => { state.quotes += 1; state.signs.push(piece.from); must(!state.alone || !codeGoesOn(state, piece)); }),
  bullet: between((state) => item(state, null)),
  number: between((state, piece, characters) => {
    const number = Number(characters.slice(0, -1));
    must(String(number).length === characters.length - 1);
    item(state, number);
  }),
  // The number that is written is another than the drawn one: it is listed, just before.
  counted: between((state) => { must(state.before === 'left'); item(state, 'listed'); }),
  box: between((state, piece, characters) => put(state, { k: 'box', checked: characters[1] !== ' ' })),
  hash: between((state, piece, characters) => { state.hash = characters.length; }),
  hashes: (state, piece) => must(state.block?.type === 'heading' && state.block.shown && (piece.from === 0 || /[ \t]/.test(state.source[piece.from - 1]))),
  underline: between((state, piece, characters) => {
    must(state.block?.type === 'heading' && !state.block.shown && state.block.level === (characters[0] === '=' ? 1 : 2));
    state.block.shown = true;
  }),
  fence: between((state, piece, characters) => {
    if (piece.last) {
      must(state.fence === null && state.block?.fence[0] === characters[0] && characters.length >= state.block.fence.length);
      Object.assign(state.block, { fence: '', over: true });
    } else {
      must(state.fence === null);
      state.fence = { signs: characters, columns: columnsOf(state.source, piece.from, (at) => state.signs.includes(at)) };
    }
  }),
  front: between((state, piece) => {
    const opens = piece.from <= 1;
    must(opens || state.block?.fence === 'front');
    if (opens) { put(state, { k: 'language', text: 'yaml' }); state.fence = { signs: 'front', columns: [0] }; }
    else Object.assign(state.block, { fence: '', over: true });
  }),
  // Two bars with no cell between them would move the cells after them.
  bar(state) {
    must(state.bars === 0 && (state.fresh || state.block?.type === 'cell'));
    state.barred ||= state.fresh;
    Object.assign(state, { fresh: false, bars: 1 });
  },
  // The row above the dashes holds the names of the columns.
  dashes: between((state) => { must(state.block?.type === 'cell' && state.rowAt >= 0); settle(state); state.spots[state.rowAt] = { ...state.spots[state.rowAt], row: 'head' }; state.rowAt = -1; }),
  language(state, piece, characters) { must(state.fence !== null); put(state, { k: 'language', text: characters }); },
  block,
  same(state, piece, characters) {
    if (state.block?.type === 'code' && state.last === '') indentKept(state, { to: piece.from }, 0);
    say(state, characters);
  },
  entity(state, piece, characters) { const text = meaning(characters); must(text !== null); say(state, text); },
  escape(state, piece) { quiet(state); must(/[!-/:-@[-`{-~]/.test(state.source[piece.to] ?? '')); },
  join: (state) => say(state, ' '),
  break(state) { quiet(state); put(state, { k: 'break' }); Object.assign(state, { near: false, last: ' ', marked: false }); },
  // A sign with a space on its inner side marks nothing: it is the sign of a product, or a star.
  on(state, piece, characters) {
    quiet(state);
    must(/\S/.test(state.source[piece.to] ?? ''));
    state.on[flagOf(characters)] += 1;
    state.marked = true;
  },
  // Marks round nothing would be signs that nobody sees go.
  off(state, piece, characters) {
    quiet(state);
    state.on[flagOf(characters)] -= 1;
    must(!state.marked && state.on[flagOf(characters)] >= 0 && /\S/.test(state.source[piece.from - 1]));
  },
  tick(state, piece, characters) {
    quiet(state);
    const length = characters.split('`').length - 1;
    must(state.ticks === 0 || state.ticks === length);
    settle(state);
    state.ticks = state.ticks === 0 ? length : 0;
  },
  open(state, piece, characters) { quiet(state); must(state.link === null); put(state, { k: 'link' }); state.link = { from: piece.to, address: null, spot: state.spots.length, sign: characters }; },
  to(state, piece, characters) { quiet(state); must(state.tail === '' && (state.link !== null || state.pictures > 0)); state.tail = characters[1] === '(' ? ')' : ']'; },
  gap(state) { quiet(state); must(state.tail === ')' && (state.before === 'address' || state.before === 'left')); },
  address(state, piece) { quiet(state); must(state.link !== null && state.link.address === null && state.tail === ')'); state.link.address = piece; },
  close(state, piece, characters) { quiet(state); linked(state, piece, characters); },
  picture(state, piece) { quiet(state); state.pictures += 1; if (state.source[piece.to] === ']') say(state, ' '); },
  shut(state, piece, characters) { quiet(state); ends(state, characters, '['); state.pictures -= 1; must(state.pictures >= 0); },
  line(state, piece) { must(state.block?.type === 'code'); indentKept(state, piece, 0); say(state, '\n'); },
  pad(state, piece) {
    must(state.block?.type === 'code' && [1, 2, 3].includes(piece.columns));
    indentKept(state, piece, piece.columns);
    say(state, ' '.repeat(piece.columns));
  },
  // A comment between two words leaves a space there, or the page would join them. Its words are listed.
  left(state, piece, characters) {
    state.alone = false;
    if (state.block === null || state.parted || state.tail !== '' || !characters.startsWith('\x3c!--')) return;
    if (piece.apart) say(state, ' ');
    else state.near = true;
  },
};

/** The list of what must be drawn, or `null` when a piece is not what it is said to be. */
export function stream(source, pieces) {
  const state = {
    source, spots: [], gathered: null, block: null, link: null, ticks: 0, pictures: 0, on: { strong: 0, emphasis: 0, struck: 0 },
    parted: true, near: false, last: '', fresh: true, newLine: true, quotes: 0, signs: [], hash: 0, fence: null, barred: false, bars: 0, alone: true, marked: false, rowAt: -1, tail: '', before: '',
  };
  try {
    for (const piece of pieces) {
      const characters = source.slice(piece.from, piece.to);
      must(Object.hasOwn(FORMS, piece.as) && FORMS[piece.as].test(characters));
      if (Object.hasOwn(BETWEEN, piece.as)) state.parted = true;
      else if (piece.as !== 'left') must(quotesIn(characters) <= (state.block?.quotes ?? 0));
      READ[piece.as](state, piece, characters);
      state.before = piece.as;
    }
    finished(state);
    headingShown(state);
    nothingDue(state);
    return state.spots;
  } catch (error) {
    if (error instanceof Unproven) return null;
    throw error;
  }
}
