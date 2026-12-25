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

/** The column of a place in its line, with tabs up to the next fourth column. The space after a `>` is part of that sign. */
function columnOf(source, place) {
  let start = place;
  while (start > 0 && source[start - 1] !== '\n' && source[start - 1] !== '\r') start -= 1;
  let column = 0;
  let signs = 0;
  for (let at = start; at < place; at += 1) {
    column += source[at] === '\t' ? 4 - (column % 4) : 1;
    if (source[at - 1] === '>' && at > start && /[ \t]/.test(source[at])) signs += 1;
  }
  return column - signs;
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
  must(state.block !== null && !state.parted);
  must(!(state.near && /\S$/.test(state.last) && /^\S/.test(text)));
  const k = state.block.type === 'code' ? 'lines' : state.ticks > 0 ? 'code' : 'text';
  const flags = FLAGS.filter((flag) => state.on[flag] > 0).join();
  if (state.gathered && (state.gathered.k !== k || state.gathered.flags !== flags)) settle(state);
  state.gathered ??= { k, flags, parts: [] };
  state.gathered.parts.push(text);
  Object.assign(state, { near: false, last: text, fresh: false });
}

function finished(state) {
  settle(state);
  must(state.link === null && state.ticks === 0 && state.pictures === 0 && FLAGS.every((flag) => state.on[flag] === 0));
}

/** A heading says where it is one: by the signs before it, or by the line under it. */
const headingShown = (state) => must(state.block?.type !== 'heading' || state.block.shown);

function block(state, piece) {
  finished(state);
  headingShown(state);
  must(state.block === null || state.parted);
  must(state.quotes <= piece.quotes);
  const heading = piece.type === 'heading';
  must(state.hash === 0 || (heading && piece.level === state.hash));
  put(state, { k: 'block', type: piece.type, quotes: piece.quotes, ...(heading ? { level: piece.level } : {}), ...(piece.type === 'cell' ? { first: state.newLine } : {}) });
  state.block = { type: piece.type, quotes: piece.quotes, level: piece.level, shown: state.hash > 0, column: state.fence };
  Object.assign(state, { parted: false, near: false, last: '', fresh: false, newLine: false, hash: 0, fence: null });
}

/** No line of code begins further right than its block does: more would be an indent that nobody sees go. */
function indentKept(state, piece, pad) {
  const column = columnOf(state.source, piece.to) - pad;
  state.block.column ??= column;
  must(column <= state.block.column);
}

function linked(state, piece) {
  must(state.link !== null);
  settle(state);
  // A link with no words to see would hide its address.
  must(state.spots.slice(state.link.spot).some((spot) => /\S/.test(spot.text ?? '')));
  put(state, { k: 'end', to: piece.target, shown: state.link.address ?? { from: state.link.from, to: piece.from }, own: state.link.address !== null });
  state.link = null;
}

const between = (read) => (state, piece, characters) => { must(state.fresh); read?.(state, piece, characters); };
/** Characters that say nothing by themselves, inside the words of a block. */
const quiet = (state) => must(state.block !== null && !state.parted);

/** Nothing more on this line. */
const REST = /[ \t]*(?:[\r\n]|$)/y;

/** What each form means for the page. */
const READ = {
  space(state, piece, characters) { if (/[\r\n]/.test(characters)) Object.assign(state, { fresh: true, newLine: true, quotes: 0 }); },
  first: (state, piece) => must(piece.from === 0),
  quote: between((state) => { state.quotes += 1; }),
  bullet: between((state) => put(state, { k: 'item', number: null })),
  number: between((state, piece, characters) => {
    const number = Number(characters.slice(0, -1));
    must(String(number).length === characters.length - 1);
    put(state, { k: 'item', number });
  }),
  // The number that is written is another than the drawn one: it is listed, just before.
  counted: between((state) => { must(state.before === 'left'); put(state, { k: 'item', number: 'listed' }); }),
  box: between((state, piece, characters) => put(state, { k: 'box', checked: characters[1] !== ' ' })),
  hash: between((state, piece, characters) => { state.hash = characters.length; }),
  hashes: (state, piece) => must(state.block?.type === 'heading' && state.block.shown && (piece.from === 0 || /[ \t]/.test(state.source[piece.from - 1]))),
  underline: between((state, piece, characters) => {
    must(state.block?.type === 'heading' && !state.block.shown && state.block.level === (characters[0] === '=' ? 1 : 2));
    state.block.shown = true;
  }),
  rule: between((state, piece) => { REST.lastIndex = piece.to; must(REST.test(state.source)); }),
  fence: between((state, piece) => {
    must(!piece.last || state.block?.type === 'code');
    state.fence = piece.last ? null : columnOf(state.source, piece.from);
  }),
  front: between((state, piece) => {
    const opens = piece.from <= 1;
    if (opens) put(state, { k: 'language', text: 'yaml' });
    state.fence = opens ? 0 : null;
  }),
  bar: (state) => { state.fresh = false; },
  dashes: between(),
  language(state, piece, characters) { must(state.fence !== null); put(state, { k: 'language', text: characters }); },
  block,
  same(state, piece, characters) {
    if (state.block?.type === 'code' && state.block.column === null) indentKept(state, { to: piece.from }, 0);
    say(state, characters);
  },
  entity(state, piece, characters) { const text = meaning(characters); must(text !== null); say(state, text); },
  escape(state, piece) { quiet(state); must(/[!-/:-@[-`{-~]/.test(state.source[piece.to] ?? '')); },
  join: (state) => say(state, ' '),
  break(state) { quiet(state); put(state, { k: 'break' }); Object.assign(state, { near: false, last: ' ' }); },
  on(state, piece, characters) { quiet(state); state.on[flagOf(characters)] += 1; },
  off(state, piece, characters) { quiet(state); state.on[flagOf(characters)] -= 1; must(state.on[flagOf(characters)] >= 0); },
  tick(state, piece, characters) {
    quiet(state);
    const length = characters.split('`').length - 1;
    must(state.ticks === 0 || state.ticks === length);
    settle(state);
    state.ticks = state.ticks === 0 ? length : 0;
  },
  open(state, piece) { quiet(state); must(state.link === null); put(state, { k: 'link' }); state.link = { from: piece.to, address: null, spot: state.spots.length }; },
  to: quiet,
  gap: quiet,
  address(state, piece) { quiet(state); must(state.link !== null); state.link.address = piece; },
  close(state, piece) { quiet(state); linked(state, piece); },
  picture(state, piece) { quiet(state); state.pictures += 1; if (state.source[piece.to] === ']') say(state, ' '); },
  shut(state) { quiet(state); state.pictures -= 1; must(state.pictures >= 0); },
  line(state, piece) { must(state.block?.type === 'code'); indentKept(state, piece, 0); say(state, '\n'); },
  pad(state, piece) {
    must(state.block?.type === 'code' && [1, 2, 3].includes(piece.columns));
    indentKept(state, piece, piece.columns);
    say(state, ' '.repeat(piece.columns));
  },
  // A comment between two words leaves a space there, or the page would join them. Its words are listed.
  left(state, piece, characters) {
    if (state.block === null || state.parted || !characters.startsWith('\x3c!--')) return;
    if (piece.apart) say(state, ' ');
    else state.near = true;
  },
};

/** The list of what must be drawn, or `null` when a piece is not what it is said to be. */
export function stream(source, pieces) {
  const state = {
    source, spots: [], gathered: null, block: null, link: null, ticks: 0, pictures: 0, on: { strong: 0, emphasis: 0, struck: 0 },
    parted: true, near: false, last: '', fresh: true, newLine: true, quotes: 0, hash: 0, fence: null, before: '',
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
    return state.spots;
  } catch (error) {
    if (error instanceof Unproven) return null;
    throw error;
  }
}
