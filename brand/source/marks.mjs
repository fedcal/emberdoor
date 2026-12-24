/**
 * The mark "La soglia", chosen by the maintainer on 2026-12-24: an arch, the rules, and a person on the
 * threshold. Grid 32 x 32. FILL stands where the paint goes. To use another mark, change only this file:
 * the kit reads the same parts whatever they draw.
 */
const FILL = 'fill="FILL"';
const disc = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" ${FILL}/>`;
const arch = (w) => { const i = 10 - w; return `<path d="M6 26V16a10 10 0 0 1 20 0v10h${-w}V16a${i} ${i} 0 0 0 ${-2 * i} 0v10z" ${FILL}/>`; };

export const MARK = Object.freeze({
  ink: arch(4.2), node: disc(16, 18.6, 4),
  /** Up to 32 px: legs on whole pixels, no finish. */
  smallInk: arch(4), smallNode: disc(16, 18, 4),
  /** For the bar of the system, on a grid of 16: it fills the space and its legs are 3 px at 16. */
  tray: `<path d="M1 15V8a7 7 0 0 1 14 0v7h-3V8a4 4 0 0 0-8 0v7z" ${FILL}/>${disc(8, 10, 2)}`,
  ball: { x: 16, y: 18.6, r: 4 },
  /** The inside, lit by the ball; the line of light along the arch; the outline that large pictures repeat. */
  lit: 'M10.200 26V16a5.800 5.800 0 0 1 11.600 0v10z', edge: 'M6.300 25.900V16a9.700 9.700 0 0 1 19.400 0v9.900', echo: { d: 'M6 26V16a10 10 0 0 1 20 0v10', x: 16, y: 26 },
});

/** The framework's mark, as in site/src/assets/mark.svg. It is not redrawn here, only used. */
export const FRAMEWORK_GLYPH = 'M9 8h14v4h-9v4h7.500v4H14v8H9z';
export const TILE_RADIUS = 7;
