// WCAG 2.2 relative luminance and contrast ratio. The four declarations below are a copy of
// emberdoor-dev's check-token-contrast.mjs (a plugin cannot import from another); a test keeps
// them identical.

/** One sRGB channel, 0 to 255, to linear light, 0 to 1. */
export const toLinear = (c) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
/** WCAG relative luminance of an sRGB colour given as three channels, 0 to 255. */
export const luminance = ([r, g, b]) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

/** WCAG contrast ratio, never rounded before it is compared with a threshold. */
export function contrastRatio(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** A ratio for people to read, cut and not rounded, so that a failing 4.4999 never prints as 4.50. */
export const showRatio = (r) => (Math.floor(r * 100) / 100).toFixed(2);

