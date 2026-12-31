// Emberdoor: OKLCH, gamut mapping, simulated colour vision and colour distance for the palette scripts.
// Apache-2.0. Node >= 22, standard library only.
//
// Conversions and contrast come from the design-tokens checker: there is one implementation.

import {
  parseCssColor, toLinear, fromLinear, linearSrgbToOklab, oklabToLinearSrgb,
} from '../../design-tokens/scripts/check-token-contrast.mjs';

const DEG = 180 / Math.PI;
const IN_GAMUT = 0.00005; // tolerance for rounding in the matrices, far below one step of 255
const clamp01 = (v) => Math.min(1, Math.max(0, v));

export const toHex = (rgb) => `#${rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('')}`;
const linearOf = (hex) => parseCssColor(hex).rgb.map(toLinear);

/** '#rrggbb' to { l, c, h }: lightness 0 to 1, chroma, hue in degrees. */
export function toOklch(hex) {
  const [l, a, b] = linearSrgbToOklab(linearOf(hex));
  return { l, c: Math.hypot(a, b), h: (Math.atan2(b, a) * DEG + 360) % 360 };
}

const linearFromOklch = ({ l, c, h }) => oklabToLinearSrgb([l, c * Math.cos(h / DEG), c * Math.sin(h / DEG)]);
const inGamut = (lin) => lin.every((v) => v >= -IN_GAMUT && v <= 1 + IN_GAMUT);

/**
 * { l, c, h } to sRGB. A colour the screen cannot show keeps its lightness and hue and loses chroma,
 * the approach CSS Color 4 describes for gamut mapping; `mapped` says that it happened.
 */
export function fromOklch(lch) {
  const hexOf = (c) => toHex(linearFromOklch({ ...lch, c }).map(fromLinear));
  if (inGamut(linearFromOklch(lch))) return { hex: hexOf(lch.c), mapped: false };
  let lo = 0;
  let hi = lch.c;
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    if (inGamut(linearFromOklch({ ...lch, c: mid }))) lo = mid; else hi = mid;
  }
  return { hex: hexOf(lo), mapped: true };
}

// G. M. Machado, M. M. Oliveira, L. A. F. Fernandes, "A Physiologically-based Model for Simulation of
// Color Vision Deficiency", IEEE TVCG 15(6), 2009, pp. 1291-1298. Severity 1.0, from
// https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html (read 2026-12-17).
// Emberdoor applies them to linear RGB; the authors' page does not say which encoding they used.
const MACHADO = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
};
// H. Brettel, F. Vienot, J. D. Mollon, "Computerized simulation of color appearance for dichromats", JOSA A 14(10),
// 1997: a colour is projected on one of two planes, and `side` tells which. The numbers, for linear sRGB with white
// as the neutral colour, are those published by libDaltonLens (public domain, commit 1a01fc1, read 2026-12-31).
// test/palette-color.test.mjs compares the result with the reference pictures of that project.
const BRETTEL_TRITAN = {
  side: [0.03901, -0.02788, -0.01113],
  planes: [
    [[1.01277, 0.13548, -0.14826], [-0.01243, 0.86812, 0.14431], [0.07589, 0.80500, 0.11911]],
    [[0.93678, 0.18979, -0.12657], [0.06154, 0.81526, 0.12320], [-0.37562, 1.12767, 0.24796]],
  ],
};
const times = (row, lin) => row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2];
export const VISIONS = ['typical', 'protan', 'deutan', 'tritan'];

function seenLinear(hex, vision) {
  const lin = linearOf(hex);
  if (vision === 'typical') return lin;
  const rows = vision === 'tritan' ? BRETTEL_TRITAN.planes[times(BRETTEL_TRITAN.side, lin) >= 0 ? 0 : 1] : MACHADO[vision];
  return rows.map((row) => clamp01(times(row, lin)));
}

/** The colour as a person with that vision is modelled to see it. */
export const simulate = (hex, vision) => toHex(seenLinear(hex, vision).map(fromLinear));

/** OKLab coordinates of the colour as seen. */
export const seenLab = (hex, vision) => linearSrgbToOklab(seenLinear(hex, vision));
export const labDistance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Distance between two colours as seen: Euclidean in OKLab, the deltaEOK of CSS Color 4. */
export const separation = (x, y, vision = 'typical') => labDistance(seenLab(x, vision), seenLab(y, vision));
