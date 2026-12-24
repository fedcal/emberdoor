// Contrast of a line of text against the picture under it, WCAG 2.2 formula. Every pixel of the box is read.
const channel = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (r, g, b) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
export const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** @param data raw pixels of the picture without its words */
export function worstContrast(data, { width, height, channels }, box) {
  const ink = luminance(...[1, 3, 5].map((i) => parseInt(box.fill.slice(i, i + 2), 16))); let worst = Infinity;
  for (let y = Math.max(0, Math.floor(box.y)); y < Math.min(height, box.y + box.h); y += 1) {
    for (let x = Math.max(0, Math.floor(box.x)); x < Math.min(width, box.x + box.w); x += 1) { const o = (y * width + x) * channels; worst = Math.min(worst, contrast(ink, luminance(data[o], data[o + 1], data[o + 2]))); }
  }
  return worst;
}
