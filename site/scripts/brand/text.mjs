// Sets text as outlines, so no image and no SVG of the kit needs the font to be installed.
import fs from 'node:fs';
import path from 'node:path';
import opentype from 'opentype.js';

/** @returns a setter bound to one variable font file. */
export function loadFont(file) {
  const bytes = fs.readFileSync(path.resolve(file));
  const font = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  const options = (weight) => ({ kerning: true, variation: { wght: weight } });
  const shape = (text, x, y, size, weight) => {
    const missing = [...text].filter((c) => c !== ' ' && font.charToGlyphIndex(c) === 0);
    if (missing.length > 0) throw new Error(`the font has no glyph for ${[...new Set(missing)].join(' ')}`);
    return font.getPath(text, x, y, size, options(weight));
  };
  const box = (text, size, weight) => shape(text, 0, 0, size, weight).getBoundingBox();
  const width = (text, size, weight) => box(text, size, weight).x2;
  const wrap = (text, size, weight, max) => text.split(' ').reduce((lines, word) => {
    const last = lines.at(-1); const next = last ? `${last} ${word}` : word;
    return last && width(next, size, weight) <= max ? [...lines.slice(0, -1), next] : last === undefined || last === '' ? [word] : [...lines, word];
  }, []);
  return {
    width, wrap, box,
    capHeight: (size, weight) => -box('H', size, weight).y1,
    d: (text, x, y, size, weight) => shape(text, x, y, size, weight).toPathData(2),
  };
}

/** The narrowest setting that keeps the number of lines: no single word is left alone under a headline. */
function balanced(font, text, size, weight, max) {
  const first = font.wrap(text, size, weight, max); if (first.length < 2) return first;
  const step = size / 8; let best = first;
  for (let m = max - step; m > size; m -= step) { const next = font.wrap(text, size, weight, m); if (next.length > first.length || next.some((l) => font.width(l, size, weight) > m)) break; best = next; }
  return best;
}

/**
 * A block of wrapped text. `y` is the top of the capitals of the first line.
 * @returns {{svg: string, box: object, bottom: number}}
 */
export function block(font, { text, x, y, size, weight = 500, max = Infinity, leading = 1.22, fill, align = 'left', balance = false }) {
  const lines = balance ? balanced(font, text, size, weight, max) : font.wrap(text, size, weight, max); const cap = font.capHeight(size, weight);
  const widths = lines.map((l) => font.width(l, size, weight)); const wide = Math.max(...widths);
  if (wide > max) throw new Error(`"${text}" does not fit ${max} px at ${size} px`);
  const left = (w) => (align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const d = lines.map((l, i) => font.d(l, left(widths[i]), y + cap + i * size * leading, size, weight)).join('');
  const bottom = y + cap + (lines.length - 1) * size * leading;
  return { svg: `<path d="${d}" fill="${fill}"/>`, box: { x: left(wide), y, w: wide, h: bottom - y + size * 0.25, fill, text }, bottom, lines: lines.length };
}
