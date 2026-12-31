/** Paints the plan of the office on a canvas. Every figure is made by lib/sprite.mjs; there is no picture file. */
import { DESK, labelOf, layoutOf, underOf } from './lib/floor.mjs';
import { SIGNS, spriteOf } from './lib/sprite.mjs';

const TITLE = 14;
/** The smallest letters of the drawing are 4.5 units: 11 pixels at this size. */
const SCALE = 2.5;
const LIGHT = { floor: '#efe6d8', tile: '#e6dbc9', wall: '#8b7c66', text: '#231f2c', sign: '#ffffff' };
const DARK = { floor: '#2f2a3b', tile: '#38324a', wall: '#7d768b', text: '#f1edf6', sign: '#1a1722' };
const cache = new Map();
const MOST_KEPT = 400;

/** One figure, painted once and then copied: this is what keeps a frame short with many agents. */
function figure(desk, frame) {
  const key = `${desk.seed}|${desk.pose}|${frame}`;
  const kept = cache.get(key);
  if (kept) return kept;
  const rows = spriteOf(desk.seed, desk.pose, frame);
  const canvas = document.createElement('canvas');
  canvas.width = rows[0].length;
  canvas.height = rows.length;
  const ctx = canvas.getContext('2d');
  rows.forEach((row, y) => row.forEach((colour, x) => { if (colour) { ctx.fillStyle = colour; ctx.fillRect(x, y, 1, 1); } }));
  if (cache.size >= MOST_KEPT) cache.clear();
  cache.set(key, canvas);
  return canvas;
}

const cut = (text, most) => (text.length > most ? `${text.slice(0, most - 1)}\u2026` : text);

function drawDesk(ctx, desk, frame, colours) {
  const sprite = figure(desk, desk.pose === 'working' ? frame : 0);
  const left = desk.x + (DESK.width - sprite.width * 2) / 2;
  ctx.drawImage(sprite, left, desk.y + 2, sprite.width * 2, sprite.height * 2);
  const sign = SIGNS[desk.pose];
  ctx.fillStyle = sign.colour;
  ctx.fillRect(desk.x + DESK.width - 9, desk.y, 8, 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 7px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(sign.mark, desk.x + DESK.width - 5, desk.y + 6.5);
  ctx.fillStyle = colours.text;
  ctx.font = '4.5px ui-monospace, monospace';
  [...labelOf(desk, 12), cut(underOf(desk, sign.word), 12)].forEach((words, i) => ctx.fillText(words, desk.x + DESK.width / 2, desk.y + DESK.height - 12 + i * 5));
}

function drawRoom(ctx, room, frame, colours) {
  ctx.fillStyle = colours.floor;
  ctx.fillRect(room.x, room.y, room.width, room.height);
  ctx.fillStyle = colours.tile;
  for (let y = 0; y < room.height; y += 8) for (let x = (y / 8) % 2 ? 8 : 0; x < room.width; x += 16) ctx.fillRect(room.x + x, room.y + y, Math.min(8, room.width - x), Math.min(8, room.height - y));
  ctx.strokeStyle = colours.wall;
  ctx.lineWidth = 1;
  ctx.strokeRect(room.x + 0.5, room.y + 0.5, room.width - 1, room.height - 1);
  ctx.fillStyle = colours.text;
  ctx.textAlign = 'left';
  ctx.font = 'bold 6px system-ui, sans-serif';
  ctx.fillText(cut(room.name, Math.floor(room.width / 4)), room.x + 4, room.y + 8);
  for (const desk of room.desks) drawDesk(ctx, desk, frame, colours);
}

/** The plans of the sessions one under the other, for a width in CSS pixels. */
export function planOf(floors, cssWidth) {
  const columns = Math.max(90, Math.floor(cssWidth / SCALE) - 8);
  let y = 0;
  const parts = floors.map(({ title, rooms }) => {
    const plan = layoutOf(rooms, columns);
    const at = y;
    y += TITLE + plan.height + 6;
    return { title, plan, y: at };
  });
  return { scale: SCALE, parts, height: Math.max(40, y) + 4 };
}

export function draw(canvas, plan, { frame, dark }) {
  const colours = dark ? DARK : LIGHT;
  const ratio = globalThis.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const size = [Math.round(width * ratio), Math.round(plan.height * plan.scale * ratio)];
  if (canvas.width !== size[0] || canvas.height !== size[1]) { [canvas.width, canvas.height] = size; canvas.style.height = `${plan.height * plan.scale}px`; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(plan.scale * ratio, 0, 0, plan.scale * ratio, 4 * plan.scale * ratio, 2 * plan.scale * ratio);
  for (const { title, plan: one, y } of plan.parts) {
    ctx.fillStyle = colours.text;
    ctx.textAlign = 'left';
    ctx.font = '6px system-ui, sans-serif';
    ctx.fillText(cut(title, Math.floor(one.width / 3.4)), 0, y + 8);
    ctx.save();
    ctx.translate(0, y + TITLE);
    for (const room of one.rooms) drawRoom(ctx, room, frame, colours);
    ctx.restore();
  }
}
