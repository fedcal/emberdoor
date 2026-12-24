// Draws the mark, its tile, the lockups and the lit scenes behind the words. Pure functions: values in, SVG out.
import { COPPER as C, SLATE as S, PALETTE } from '../../../brand/source/brand.mjs';
import { FRAMEWORK_GLYPH, MARK, TILE_RADIUS } from '../../../brand/source/marks.mjs';

export const THEME = Object.freeze({
  dark: { tile: S[850], top: S[800], mid: S[850], low: PALETTE.dark['surface-sunken'], rim: [S[500], S[750], S[800]], ink: PALETTE.dark['text-default'], ball: [C[200], C[400], C[500]], stops: [0, 0.4, 1], reach: 2.3, node: C[400], text: PALETTE.dark['text-default'], muted: PALETTE.dark['text-muted'] },
  light: { tile: S[0], top: S[0], mid: S[50], low: S[200], rim: [S[200], S[300], S[400]], ink: S[900], ball: [C[400], C[500], C[600]], stops: [0, 0.22, 1], reach: 1.6, node: C[500], text: S[900], muted: PALETTE.light['text-muted'] },
});
const stop = (o, c, a = 1) => `<stop offset="${o}" stop-color="${c}"${a < 1 ? ` stop-opacity="${a}"` : ''}/>`;
const lin = (id, [x1, y1, x2, y2], ...s) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${s.join('')}</linearGradient>`;
const rad = (id, [cx, cy, r], ...s) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${s.join('')}</radialGradient>`;
const paint = (shape, fill) => shape.replaceAll('FILL', fill);
export const document = (w, h, body, label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${label ? ` role="img" aria-label="${label}"` : ''}>${body}</svg>`;

const tileDefs = (id, t) => lin(`${id}-t`, [0, 0, 0, 32], stop(0, t.top), stop(0.55, t.mid), stop(1, t.low)) + lin(`${id}-e`, [0, 0, 0, 32], ...t.rim.map((c, i) => stop(i / 2, c)));
const ballPaint = (id, t, b) => rad(`${id}-c`, [b.x - b.r * 0.35, b.y - b.r * 0.45, b.r * t.reach], ...t.ball.map((c, i) => stop(t.stops[i], c)));

/** The mark with its glass finish, no tile. `floor` lights the inside of the mark. */
export function finished(id, theme) {
  const m = MARK; const t = THEME[theme]; const dark = theme === 'dark';
  const node = m.ball;
  const defs = ballPaint(id, t, node) + lin(`${id}-a`, [8, 6, 24, 26], stop(0, t.ink), stop(1, t.ink, 0.62))
    + lin(`${id}-i`, [0, 10, 0, 26], stop(0, C[500], 0), stop(1, dark ? C[500] : C[200], dark ? 0.38 : 0.7)) + lin(`${id}-r`, [6, 6, 26, 26], stop(0, S[0], dark ? 0.9 : 0.35), stop(0.6, S[0], 0));
  const lit = m.lit ? `<path d="${m.lit}" fill="url(#${id}-i)"/>` : '';
  const edge = m.edge ? `<path d="${m.edge}" fill="none" stroke="url(#${id}-r)" stroke-width=".35"/>` : '';
  return `<defs>${defs}</defs>${lit}${paint(m.ink, `url(#${id}-a)`)}${edge}${paint(m.node, `url(#${id}-c)`)}`;
}
/**
 * The app icon on its tile, 32 x 32. `square` leaves the corners to a system
 * that cuts them itself; `inset` shrinks the tile and not the mark, so at 16 px its legs stay on whole pixels. */
export function appTile(id, theme, { small = false, square = false, inset = 0 } = {}) {
  const t = THEME[theme]; const m = MARK; const r = square ? 0 : TILE_RADIUS;
  if (small) {
    if (inset > 0) return `<rect x="${inset}" y="${inset}" width="${32 - 2 * inset}" height="${32 - 2 * inset}" rx="${r - inset / 2}" fill="${t.tile}"/>${paint(m.smallInk, t.ink)}${paint(m.smallNode, t.node)}`;
    const edge = theme === 'light' ? `<rect width="32" height="32" rx="${r}" fill="${S[300]}"/><rect x="1" y="1" width="30" height="30" rx="${Math.max(0, r - 1)}" fill="${t.tile}"/>` : `<rect width="32" height="32" rx="${r}" fill="${t.tile}"/>`;
    return edge + paint(m.smallInk, t.ink) + paint(m.smallNode, t.node);
  }
  const rim = square ? '' : `<rect x=".2" y=".2" width="31.600" height="31.600" rx="6.800" fill="none" stroke="url(#${id}-e)" stroke-width=".4"/>`;
  return `<defs>${tileDefs(id, t)}</defs><rect width="32" height="32" rx="${r}" fill="url(#${id}-t)"/>${rim}${finished(`${id}m`, theme)}`;
}
export const frameworkTile = () => `<rect width="32" height="32" rx="${TILE_RADIUS}" fill="${C[500]}"/><path d="${FRAMEWORK_GLYPH}" fill="${S[0]}"/>`;
/** One ink: the shapes alone for the app, the letter cut out of its tile for the framework. */
export const oneInk = (name, ink) => (name === 'framework'
  ? `<path fill-rule="evenodd" d="M7 0h18a7 7 0 0 1 7 7v18a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7V7a7 7 0 0 1 7-7z${FRAMEWORK_GLYPH}" fill="${ink}"/>`
  : paint(MARK.ink, ink) + paint(MARK.node, ink));

/** The mark for the bar of the system, one ink, on a grid of 16. */
export const trayGlyph = (ink) => paint(MARK.tray, ink);
export const place = (body, x, y, size) => `<g transform="translate(${x} ${y}) scale(${size / 32})">${body}</g>`;

/** The room: deep slate, one warm light at (x, y). Everything stays dark enough for light text; the kit measures it. */
export function room(id, w, h, { x, y, power = 1 }) {
  const big = Math.max(w, h);
  return `<defs>${lin(`${id}-b`, [0, 0, 0, h], stop(0, S[850]), stop(0.5, S[900]), stop(1, S[950]))}${rad(`${id}-l`, [x, y, big * 0.62], stop(0, C[500], 0.5 * power), stop(0.35, C[700], 0.24 * power), stop(1, C[900], 0))}${rad(`${id}-k`, [w * 0.1, 0, big * 0.7], stop(0, S[500], 0.2), stop(1, S[500], 0))}</defs><rect width="${w}" height="${h}" fill="url(#${id}-b)"/><rect width="${w}" height="${h}" fill="url(#${id}-k)"/><rect width="${w}" height="${h}" fill="url(#${id}-l)"/>`;
}
/** The mark as a place: solid in the middle, its outline repeated outwards in glass, its light on the floor. */
export function scene(id, { cx, floor, size, echoes = 4, step = 1.34 }) {
  const m = MARK; const k = size / 32; const { d, x, y } = m.echo; const b = m.ball;
  const at = (px, py) => [cx + (px - x) * k, floor + (py - y) * k]; const [bx, by] = at(b.x, b.y);
  const ring = (i) => { const s = k * step ** i; const fade = 0.62 ** (i - 1);
    return `<g transform="translate(${cx} ${floor}) scale(${s}) translate(${-x} ${-y})"><path d="${d}" fill="${S[0]}" fill-opacity="${(0.05 * fade).toFixed(3)}"/><path d="${d}" fill="none" stroke="url(#${id}-g)" stroke-opacity="${(0.95 * fade).toFixed(3)}" stroke-width="${(1.5 / s).toFixed(4)}"/></g>`; };
  const rings = Array.from({ length: echoes }, (_, i) => ring(echoes - i)).join('');
  const spill = m.lit ? `<path d="M${at(10.2, 26).join(' ')}L${at(21.8, 26).join(' ')}L${at(31, 40).join(' ')}L${at(1, 40).join(' ')}z" fill="url(#${id}-f)" filter="url(#${id}-s)"/>` : '';
  const defs = lin(`${id}-g`, [6, 6, 26, 26], stop(0, S[0], 0.85), stop(0.45, S[300], 0.25), stop(1, C[300], 0.7))
    + rad(`${id}-h`, [bx, by, size * 0.42], stop(0, C[300], 0.75), stop(0.3, C[500], 0.34), stop(1, C[600], 0))
    + `<linearGradient id="${id}-f" gradientUnits="userSpaceOnUse" x1="0" y1="${floor}" x2="0" y2="${floor + 14 * k}">${stop(0, C[400], 0.6)}${stop(1, C[500], 0)}</linearGradient>`
    + `<filter id="${id}-s" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${(size * 0.022).toFixed(1)}"/></filter><filter id="${id}-w" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${(size * 0.05).toFixed(1)}"/></filter>`;
  const body = place(finished(`${id}m`, 'dark'), cx - x * k, floor - y * k, size);
  const shade = place(paint(m.ink, S[1000]), cx - x * k, floor - y * k + size * 0.02, size);
  return `<defs>${defs}</defs>${rings}${spill}<g opacity=".55" filter="url(#${id}-w)">${shade}</g><circle cx="${bx}" cy="${by}" r="${size * 0.42}" fill="url(#${id}-h)"/>${body}`;
}
/** A pane of glass: light from above, a thin bright edge, a soft shadow under it. */
export function glass(id, x, y, w, h, r = 32, strength = 1) {
  const defs = lin(`${id}-p`, [x, y, x, y + h], stop(0, S[0], 0.13 * strength), stop(1, S[0], 0.04 * strength)) + lin(`${id}-q`, [x, y, x + w, y + h], stop(0, S[0], 0.55), stop(0.4, S[0], 0.12), stop(1, C[300], 0.4))
    + `<filter id="${id}-d" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="26"/></filter>`;
  return `<defs>${defs}</defs><rect x="${x}" y="${y + 22}" width="${w}" height="${h}" rx="${r}" fill="${S[1000]}" fill-opacity=".45" filter="url(#${id}-d)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${S[850]}" fill-opacity=".72"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#${id}-p)"/><rect x="${x + 0.75}" y="${y + 0.75}" width="${w - 1.5}" height="${h - 1.5}" rx="${r - 0.75}" fill="none" stroke="url(#${id}-q)" stroke-width="1.500"/>`;
}
