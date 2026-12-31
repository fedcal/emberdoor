/**
 * The office for the pane: as cells for a terminal and as an SVG for Desktop and VS Code. The same plan and the
 * same figures as the page. Plain functions: they return numbers and text, and touch nothing.
 */
import { DESK, labelOf, layoutOf, underOf } from './floor.mjs';
import { SIGNS, spriteOf } from './sprite.mjs';

const CELL = Object.freeze({ desk: Object.freeze({ width: 16, height: 10 }), title: 1, gap: 1 });
const DEFAULT = 0x01000000;
const HALF = 0x2580;
const SPACE = 0x20;
const ROOM = 0x00302b3d;
const INK = 0x00f1edf6;
const MOST_ROWS = 256;
const MOST_COLUMNS = 512;

const number = (colour) => Number.parseInt(colour.slice(1), 16);
const cut = (text, most) => (text.length > most ? `${text.slice(0, Math.max(0, most - 1))}\u2026` : text);
/** One printable character of one cell, or a question mark: a cell that is not is refused with the whole drawing. */
const glyph = (letter) => { const code = letter.codePointAt(0); return (code >= 0x20 && code < 0x7f) || code === 0x2026 ? code : 0x3f; };

/** `{ columns, rows, words }`, three numbers a cell: what is written, its colour and the colour behind it. */
export function cellsOf(rooms, width, height = MOST_ROWS) {
  const columns = Math.max(CELL.desk.width + 2, Math.min(MOST_COLUMNS, width));
  const plan = layoutOf(rooms, columns, CELL);
  const rows = Math.max(1, Math.min(MOST_ROWS, height, plan.height));
  const words = new Uint32Array(columns * rows * 3);
  for (let i = 0; i < words.length; i += 3) words.set([SPACE, DEFAULT, DEFAULT], i);
  const put = (x, y, code, ink, behind) => { if (x >= 0 && x < columns && y >= 0 && y < rows) words.set([code, ink, behind], (y * columns + x) * 3); };
  const write = (text, x, y, most, ink, behind = ROOM) => [...cut(text, most)].forEach((letter, i) => put(x + i, y, glyph(letter), ink, behind));
  const paint = (sprite, x, y) => {
    for (let r = 0; r < sprite.length; r += 2) for (let c = 0; c < sprite[r].length; c += 1) {
      const [top, bottom] = [sprite[r][c], sprite[r + 1]?.[c] ?? null];
      if (top || bottom) put(x + c, y + r / 2, HALF, top ? number(top) : ROOM, bottom ? number(bottom) : ROOM);
    }
  };
  for (const room of plan.rooms) {
    for (let y = 0; y < room.height; y += 1) for (let x = 0; x < room.width; x += 1) put(room.x + x, room.y + y, SPACE, INK, ROOM);
    write(room.name, room.x + 1, room.y, room.width - 2, INK);
    for (const desk of room.desks) {
      paint(spriteOf(desk.seed, desk.pose), desk.x, desk.y);
      write(` ${SIGNS[desk.pose].mark} `, desk.x + 12, desk.y, 3, 0x00ffffff, number(SIGNS[desk.pose].colour));
      labelOf(desk, CELL.desk.width - 1).forEach((words, i) => write(words, desk.x, desk.y + 6 + i, CELL.desk.width - 1, INK));
      write(desk.tool ? `${SIGNS[desk.pose].word} ${desk.tool}` : SIGNS[desk.pose].word, desk.x, desk.y + 8, CELL.desk.width - 1, INK);
    }
  }
  return { columns, rows, words };
}

const safe = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The pixels of a figure as one path for each colour, so that a full office stays a short text. */
function pathsOf(sprite, x, y) {
  const paths = new Map();
  sprite.forEach((row, r) => {
    for (let c = 0; c < row.length; c += 1) {
      if (!row[c]) continue;
      let end = c;
      while (row[end + 1] === row[c]) end += 1;
      paths.set(row[c], `${paths.get(row[c]) ?? ''}M${x + c * 2} ${y + r * 2}h${(end - c + 1) * 2}v2h-${(end - c + 1) * 2}z`);
      c = end;
    }
  });
  return [...paths].map(([colour, d]) => `<path fill="${colour}" d="${d}"/>`).join('');
}

export function svgOf(rooms, columns = 260) {
  const plan = layoutOf(rooms, columns);
  const text = (x, y, size, words, more = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="#f1edf6" ${more}>${safe(words)}</text>`;
  const desks = (desk) => [
    pathsOf(spriteOf(desk.seed, desk.pose), desk.x + 5, desk.y + 2),
    `<rect x="${desk.x + DESK.width - 9}" y="${desk.y}" width="8" height="8" fill="${SIGNS[desk.pose].colour}"/>`,
    text(desk.x + DESK.width - 5, desk.y + 6.5, 7, SIGNS[desk.pose].mark, 'text-anchor="middle" font-weight="bold"'),
    ...[...labelOf(desk, 12), cut(underOf(desk, SIGNS[desk.pose].word), 12)].map((words, i) => text(desk.x + DESK.width / 2, desk.y + DESK.height - 12 + i * 5, 4.5, words, 'text-anchor="middle"')),
  ].join('');
  const room = (r) => `<rect x="${r.x + 0.5}" y="${r.y + 0.5}" width="${r.width - 1}" height="${r.height - 1}" fill="#302b3d" stroke="#7d768b"/>${text(r.x + 4, r.y + 8, 6, cut(r.name, 30), 'font-weight="bold"')}${r.desks.map(desks).join('')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${plan.width} ${plan.height}" font-family="ui-monospace, monospace">${plan.rooms.map(room).join('')}</svg>`;
}
