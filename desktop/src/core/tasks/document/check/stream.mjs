/**
 * What the page must draw, worked out from the characters of the source and the form of each piece, in the order of
 * the source. A piece that stands where its form cannot stand breaks a rule (rules.mjs). The tree is not looked at here.
 */
import { visible } from '../../../plain.mjs';
import { columnsOf, itemFrom, itemsAt, signsOn } from './columns.mjs';
import { FLAGS } from './drawn.mjs';
import { BETWEEN, flagOf, FORMS, goesOver, meaning, quotesIn } from './grammar.mjs';
import { must } from './rules.mjs';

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

/** A text of the block that is open. */
function say(state, text) {
  if (!must(state, 'words-place', state.block !== null && !state.parted && state.tail === '')) return;
  must(state, 'words-joined', !(state.near && /\S/.test(state.last) && /^\S/.test(text)));
  const k = state.block.type === 'code' ? 'lines' : state.ticks > 0 ? 'code' : 'text';
  const flags = FLAGS.filter((flag) => state.on[flag] > 0).join();
  if (state.gathered && (state.gathered.k !== k || state.gathered.flags !== flags)) settle(state);
  state.gathered ??= { k, flags, parts: [] };
  state.gathered.parts.push(text);
  Object.assign(state, { near: false, last: text.slice(-1), fresh: false, marked: false });
}

/** The words of a block are over: what opened among them has closed. A link that has not is like none that is drawn. */
function finished(state) {
  settle(state);
  must(state, 'tick-pair', state.ticks === 0);
  must(state, 'picture-pair', state.pictures === 0);
  must(state, 'mark-pair', FLAGS.every((flag) => state.on[flag] === 0));
  must(state, 'heading-shown', state.block?.type !== 'heading' || state.block.shown);
}

/** A line that begins like another block ends the table above it. If it is none after all, it may hold the names of a new one. */
const ENDS_TABLE = /^(?:\x3c!--|```|~~~|>|#{1,6}[ \t]|(?:[-+*]|1[.)])[ \t])/;

/** A row of cells is over:it was above the dashes, or just under another row. */
function rowOver(state) {
  must(state, 'row-place', !state.loose);
  state.loose = false;
}

/** What a sign at the start of a line announced has come. `piece` is the block after it, or nothing at the end. */
function announced(state, piece) {
  must(state, 'hash-level', state.hash === 0 || (piece?.type === 'heading' && piece.level === state.hash));
  must(state, 'fence-code', state.fence === null || piece?.type === 'code');
  must(state, 'bar-cell', !state.barred || piece?.type === 'cell');
}

function block(state, piece) {
  finished(state);
  announced(state, piece);
  must(state, 'block-apart', state.block === null || state.parted);
  must(state, 'quote-depth', state.quotes === piece.quotes);
  const [heading, cell] = [piece.type === 'heading', piece.type === 'cell'];
  if (!cell || state.newLine) rowOver(state);
  const row = cell ? { row: state.newLine ? 'next' : '' } : {};
  put(state, { k: 'block', type: piece.type, quotes: piece.quotes, items: state.items.length, ...(heading ? { level: piece.level } : {}), ...row });
  if (cell && state.newLine) {
    const names = state.fresh && ENDS_TABLE.test(state.source.slice(piece.from, piece.from + 8));
    Object.assign(state, { loose: !state.tabled || !justUnder(state), names, rowAt: state.spots.length - 1 });
  }
  state.tabled &&= cell;
  state.block = { type: piece.type, quotes: piece.quotes, items: state.items.length, level: piece.level, shown: state.hash > 0, columns: state.fence?.columns ?? null, fence: state.fence?.signs ?? '', over: false };
  Object.assign(state, { parted: false, near: false, last: '', fresh: false, newLine: false, gap: false, hash: 0, fence: null, barred: false, bars: 0 });
}

/**
 * A line of code: it is indented for the items that hold the code, unless it is empty, and it begins no further right
 * than its block does, for more would be an indent that nobody sees go.
 */
function codeLine(state, place, pad = 0, isFirst = state.last === '') {
  // Before the first words of the block a comment may stand on their line; before any other line, only signs.
  const isSign = isFirst ? (at) => state.signs.includes(at) : undefined;
  let words = place;
  while (state.source[words] === ' ' || state.source[words] === '\t') words += 1;
  if (/[^\r\n]/.test(state.source[words] ?? '\n')) {
    const parts = columnsOf(state.source, words, isSign);
    must(state, 'only-a-paragraph', state.items.every(({ quotes, content }) => (parts[quotes] ?? -1) >= content));
  }
  const column = columnsOf(state.source, place, isSign).at(-1) - pad;
  state.block.columns ??= column;
  must(state, 'indent-kept', column <= state.block.columns);
}

/** How a link or a picture ends goes by how its words did: `](` with `)`, `][` with `]`, and `<` with `>`. */
function ends(state, characters, sign) {
  if (state.tail !== '') must(state, 'link-end', characters.endsWith(state.tail) && !characters.startsWith(']('));
  else must(state, 'link-end', sign === '[' ? characters[0] === ']' : characters === { '<': '>', '': '' }[sign]);
  state.tail = '';
}

function linked(state, piece, characters) {
  if (!must(state, 'link-pair', state.link !== null)) return;
  const { sign, spot, from, address } = state.link;
  ends(state, characters, sign);
  settle(state);
  must(state, 'link-words', state.spots.slice(spot).some(({ text }) => /\S/.test(text ?? '')));
  put(state, { k: 'end', to: piece.target, shown: address ?? { from, to: piece.from }, own: address !== null, sign });
  state.link = null;
}

function item(state, piece, number) {
  put(state, { k: 'item', number, items: state.items.length });
  const opened = itemFrom(state, piece);
  Object.assign(state, { items: [...state.items, opened], bare: opened.empty ? opened : null, gap: true });
}

/** Whether a sign of a quote stands in a line that still belongs to a block of code: there it is a word. */
function codeGoesOn(state, piece) {
  const { block: open } = state;
  return open?.type === 'code' && !open.over && state.quotes === open.quotes + 1 && state.items.length === open.items && columnsOf(state.source, piece.from).at(-1) >= (open.columns ?? 0);
}

/** A sign that stands under the words of a block, in the line just after them and in the same quotes and items. */
const justUnder = (state) => !state.gap && inSame(state);
const inSame = ({ quotes, items, block: open }) => open !== null && quotes === open.quotes && items.length === open.items;

/** Where a picture begins or ends, or a comment stands: a space there, or no word on one of the two sides. */
function edge(state, piece) {
  if (piece.apart) say(state, ' ');
  else state.near = true;
}

const between = (read) => (state, piece, characters) => { must(state, 'line-start', state.fresh); read?.(state, piece, characters); };
/** Characters that say nothing by themselves, inside the words of a block. */
const among = (read) => (state, piece, characters) => { if (must(state, 'sign-place', state.block !== null && !state.parted)) read?.(state, piece, characters); };

/** What each form means for the page. */
const READ = {
  space(state, piece, characters) {
    const lines = characters.match(/\r\n?|\n/g)?.length ?? 0;
    if (lines === 0) return;
    const emptied = state.empty || lines > 1;
    if (emptied) emptyLine(state, lines > 1 ? 0 : state.quotes);
    Object.assign(state, { fresh: true, newLine: true, empty: true, gap: state.gap || emptied, quotes: 0, signs: [], bars: 0 });
  },
  first: (state, piece) => must(state, 'first-place', piece.from === 0),
  quote: between((state, piece) => {
    state.quotes += 1;
    must(state, 'quote-in-code', !state.empty || !codeGoesOn(state, piece));
    state.signs.push(piece.from);
  }),
  bullet: between((state, piece) => item(state, piece, null)),
  number: between((state, piece, characters) => {
    const number = Number(characters.slice(0, -1));
    must(state, 'number-written', String(number).length === characters.length - 1);
    item(state, piece, number);
  }),
  // The number that is written is another than the drawn one.
  counted: between((state, piece) => { must(state, 'counted-listed', state.before === 'left'); item(state, piece, 'listed'); }),
  box: between((state, piece, characters) => put(state, { k: 'box', checked: characters[1] !== ' ' })),
  hash: between((state, piece, characters) => { state.hash = characters.length; }),
  hashes: (state, piece) => must(state, 'hashes-place', state.block?.type === 'heading' && state.block.shown && !state.fresh && /[ \t]/.test(state.source[piece.from - 1])),
  underline: between((state, piece, characters) => {
    must(state, 'underline-level', state.block?.type === 'heading' && !state.block.shown && state.block.level === (characters[0] === '=' ? 1 : 2));
    must(state, 'underline-place', justUnder(state));
    if (state.block) state.block.shown = true;
  }),
  fence: between((state, piece, characters) => {
    if (!piece.last) {
      must(state, 'fence-code', state.fence === null);
      state.fence = { signs: characters, columns: columnsOf(state.source, piece.from, (at) => state.signs.includes(at)).at(-1) };
      return;
    }
    const { block: open } = state;
    if (must(state, 'fence-close', open !== null && open.fence[0] === characters[0] && characters.length >= open.fence.length && !open.over && inSame(state))) Object.assign(open, { fence: '', over: true });
  }),
  front: between((state, piece) => {
    if (piece.from <= 1) { put(state, { k: 'language', text: 'yaml' }); state.fence = { signs: 'front', columns: 0 }; }
    else if (must(state, 'front-place', state.block?.fence === 'front')) Object.assign(state.block, { fence: '', over: true });
  }),
  // Two bars with no cell between them would move the cells after them.
  bar(state) {
    must(state, 'bar-place', state.bars === 0 && (state.fresh || state.block?.type === 'cell'));
    state.barred ||= state.fresh;
    Object.assign(state, { fresh: false, bars: 1 });
  },
  // The row above the dashes holds the names of the columns.
  dashes: between((state) => {
    must(state, 'dashes-place', (state.loose || state.names) && justUnder(state));
    if (state.block?.type !== 'cell') return;
    settle(state);
    state.spots[state.rowAt] = { ...state.spots[state.rowAt], row: 'head' };
    Object.assign(state, { loose: false, names: false, tabled: true });
  }),
  language(state, piece, characters) { must(state, 'language-place', state.fence !== null); put(state, { k: 'language', text: characters }); },
  block,
  same(state, piece, characters) {
    if (state.block?.type === 'code' && state.last === '') codeLine(state, piece.from);
    say(state, characters);
  },
  entity(state, piece, characters) { const text = meaning(characters); must(state, 'entity-known', text !== null); say(state, text ?? characters); },
  escape: among((state, piece) => must(state, 'escape-sign', /[!-/:-@[-`{-~]/.test(state.source[piece.to] ?? ''))),
  join: (state) => say(state, ' '),
  break: among((state) => { put(state, { k: 'break' }); Object.assign(state, { near: false, last: ' ', marked: false }); }),
  // A sign with a space on its inner side marks nothing: it is the sign of a product, or a star.
  on: among((state, piece, characters) => {
    must(state, 'mark-side', /\S/.test(state.source[piece.to] ?? ''));
    state.on[flagOf(characters)] += 1;
    state.marked = true;
  }),
  off: among((state, piece, characters) => {
    const flag = flagOf(characters);
    must(state, 'mark-side', /\S/.test(state.source[piece.from - 1]));
    must(state, 'mark-words', !state.marked);
    if (must(state, 'mark-pair', state.on[flag] > 0)) state.on[flag] -= 1;
  }),
  tick: among((state, piece, characters) => {
    const length = characters.split('`').length - 1;
    must(state, 'tick-pair', state.ticks === 0 || state.ticks === length);
    settle(state);
    state.ticks = state.ticks === 0 ? length : 0;
  }),
  open: among((state, piece, characters) => {
    put(state, { k: 'link' });
    state.link = { from: piece.to, address: null, spot: state.spots.length, sign: characters };
  }),
  to: among((state, piece, characters) => { must(state, 'link-tail', state.tail === '' && (state.link !== null || state.pictures > 0)); state.tail = characters[1] === '(' ? ')' : ']'; }),
  gap: among((state) => must(state, 'link-tail', state.tail === ')' && (state.before === 'address' || state.before === 'left'))),
  address: among((state, piece) => { if (must(state, 'link-tail', state.link !== null && state.link.address === null && state.tail === ')')) state.link.address = piece; }),
  close: among(linked),
  picture: among((state, piece) => { state.pictures += 1; edge(state, piece); }),
  shut: among((state, piece, characters) => {
    ends(state, characters, '[');
    if (must(state, 'picture-pair', state.pictures > 0)) state.pictures -= 1;
    edge(state, piece);
  }),
  line(state, piece) { if (must(state, 'line-place', state.block?.type === 'code')) { codeLine(state, piece.to, 0, false); say(state, '\n'); } },
  pad(state, piece) {
    if (!must(state, 'line-place', state.block?.type === 'code') || !must(state, 'pad-width', [1, 2, 3].includes(piece.columns))) return;
    codeLine(state, piece.to, piece.columns);
    say(state, ' '.repeat(piece.columns));
  },
  // The words of a comment are listed. Two words that it stands between are set apart.
  left(state, piece, characters) {
    if (state.block === null || state.parted) {
      state.gap = true;
      // What follows a comment of more lines is in the quotes where the comment began, behind the signs of its own line.
      if (goesOver(characters)) state.signs = signsOn(state.source, piece.to, state.quotes);
    } else if (state.tail === '' && characters.startsWith('\x3c!--')) edge(state, piece);
  },
};

/** A line with nothing but `signs` signs of quotes ends the quotes that have more, what they hold, and an item with nothing in it. */
function emptyLine(state, signs) {
  if (state.block?.quotes > signs) state.block.over = true;
  Object.assign(state, { items: state.items.filter((one) => one.quotes <= signs && one !== state.bare), bare: null });
}

/** The first piece on a line that is no sign of a quote tells which items are still open. Code has its own rule. */
function lineBegins(state, piece) {
  if (piece.as === 'space' || piece.as === 'first') return;
  if (state.empty && state.fence === null) state.items = itemsAt(state, piece.from, piece.as === 'quote');
  if (piece.as === 'quote') {
    // A quote that begins in the item is something in it.
    if (state.bare?.quotes <= state.quotes) state.bare = null;
    return;
  }
  // Code is over where anything but its own end begins a line.
  if (state.empty && state.block?.type === 'code' && !piece.last && piece.as !== 'front') state.block.over = true;
  Object.assign(state, { empty: false, bare: null });
}

/** The words of a block that go over the end of a line. */
function goesOn(state, piece, characters) {
  const [signs, quotes] = [quotesIn(characters), state.block?.quotes ?? 0];
  must(state, 'line-quotes', signs <= quotes);
  if (!goesOver(characters)) return;
  if (piece.as === 'line') must(state, 'only-a-paragraph', signs >= quotes);
  else must(state, 'only-a-paragraph', state.block?.type === 'paragraph' || (state.block?.type === 'heading' && !state.block.shown));
}

const begin = (source, broken) => ({
  source, broken, spots: [], gathered: null, block: null, link: null, ticks: 0, pictures: 0, on: { strong: 0, emphasis: 0, struck: 0 },
  // Since the last piece of words, on this line, and of the block to come.
  parted: true, near: false, last: '', marked: false, tail: '', before: '', fresh: true, newLine: true, empty: true, gap: false,
  quotes: 0, signs: [], items: [], bare: null, hash: 0, fence: null, barred: false, bars: 0, rowAt: -1, loose: false, names: false, tabled: false,
});

/** The list of what must be drawn. The rules that a piece breaks go into `broken`, and then the list is worth nothing. */
export function stream(source, pieces, broken) {
  const state = begin(source, broken);
  for (const piece of pieces) {
    const characters = source.slice(piece.from, piece.to);
    if (!must(state, 'form', Object.hasOwn(FORMS, piece.as) && FORMS[piece.as].test(characters))) continue;
    if (Object.hasOwn(BETWEEN, piece.as)) state.parted = true;
    else if (piece.as !== 'left' && piece.as !== 'block') goesOn(state, piece, characters);
    lineBegins(state, piece);
    READ[piece.as](state, piece, characters);
    state.before = piece.as;
  }
  finished(state);
  announced(state);
  rowOver(state);
  return state.spots;
}
