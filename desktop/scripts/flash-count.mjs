/**
 * Flashes as WCAG 2.3.1 defines them. A change is 10% or more of the greatest relative luminance, with the darker side
 * under 0.80; two opposing changes are a flash, so more than three flashes in one second are seven changes. A change that
 * involves a saturated red counts by its chromaticity (more than 0.2 in the CIE 1976 diagram). Each pixel is counted, and
 * what fails is an area: more than a quarter of any field of 10 degrees, 341 x 256 pixels, flashing so within the same
 * second. A thin edge that moves changes its pixels often and is far under it. Pure: the pixels and the moment are given.
 */
export const MOST_CHANGES = 6;
/** So many changes of a pixel are remembered: the most that is told. */
const KEPT = 16;
/** A field of 10 degrees of view, in CSS pixels, and the most of it that may flash: WCAG, "general flash threshold". */
export const FIELD = Object.freeze({ width: 341, height: 256, most: Math.floor(341 * 256 * 0.25) });

const linear = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

/** The box of each pixel, or -1. */
function boxesOf(width, height, boxes) {
  const box = new Int16Array(width * height).fill(-1);
  boxes.forEach(([x, y, w, h], i) => {
    for (let row = Math.max(0, y | 0); row < Math.min(height, y + h); row += 1) for (let column = Math.max(0, x | 0); column < Math.min(width, x + w); column += 1) box[row * width + column] = i;
  });
  return box;
}

/** The last changes of each pixel: `add` notes one, and says how many it had in the last second. */
function changesOf(size) {
  const [times, count] = [new Float64Array(size * KEPT).fill(-1e9), new Uint32Array(size)];
  return (i, t) => {
    times[i * KEPT + (count[i] % KEPT)] = t;
    count[i] += 1;
    let within = 0;
    for (let j = 0; j < Math.min(KEPT, count[i]); j += 1) if (t - times[i * KEPT + j] <= 1000) within += 1;
    return within;
  };
}

/**
 * The most pixels that failed in the last second inside one field, at every place it can lie: the pixels of each column
 * in the rows of the field are kept while it moves down, and their sum over its columns while it moves across. Exact, so
 * never too low. A picture smaller than a field is all in one.
 */
function inOneField(lastFailed, width, t) {
  const failing = (i) => (i >= 0 && t - lastFailed[i] <= 1000 ? 1 : 0);
  const column = new Int32Array(width);
  let most = 0;
  for (let row = 0; row < lastFailed.length; row += width) {
    let sum = 0;
    for (let x = 0; x < width; x += 1) {
      column[x] += failing(row + x) - failing(row + x - FIELD.height * width);
      sum += column[x] - (x >= FIELD.width ? column[x - FIELD.width] : 0);
      if (sum > most) most = sum;
    }
  }
  return most;
}

/** The light and the colour of each pixel: `see` takes the next one, and says whether either of them changed. */
function eyeOf(size) {
  const [direction, high, low, us, vs, reds] = [new Int8Array(size), new Float32Array(size), new Float32Array(size), new Float32Array(size), new Float32Array(size), new Uint8Array(size)];
  const lightOf = (i, L) => {
    if (direction[i] >= 0) {
      if (L > high[i]) high[i] = L;
      else if (high[i] - L >= 0.1 && L < 0.8) { direction[i] = -1; low[i] = L; return true; }
    }
    if (direction[i] <= 0) {
      if (L < low[i]) low[i] = L;
      else if (L - low[i] >= 0.1 && low[i] < 0.8) { direction[i] = 1; high[i] = L; return true; }
    }
    return false;
  };
  return (i, [r, g, b], first) => {
    const [R, G, B] = [linear[r], linear[g], linear[b]];
    const L = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    const X = 0.4124 * R + 0.3576 * G + 0.1805 * B;
    const d = X + 15 * L + 3 * (0.0193 * R + 0.1192 * G + 0.9505 * B) || 1;
    const [u, v] = [(4 * X) / d, (9 * L) / d];
    const isRed = R + G + B > 0.02 && R / (R + G + B) >= 0.8 ? 1 : 0;
    if (first) { high[i] = L; low[i] = L; us[i] = u; vs[i] = v; reds[i] = isRed; return { light: false, red: false }; }
    const red = (isRed || reds[i]) && Math.hypot(u - us[i], v - vs[i]) > 0.2;
    if (red) { us[i] = u; vs[i] = v; reds[i] = isRed; }
    return { light: lightOf(i, L), red: Boolean(red) };
  };
}

/**
 * `boxes` are `[x, y, width, height]`, one for each thing told apart; the field of view counts every pixel, in a box or
 * not. `look(rgba, ms)` takes the next picture.
 */
export function flashCounter(width, height, boxes) {
  const size = width * height;
  const box = boxesOf(width, height, boxes);
  const see = eyeOf(size);
  const kinds = [['light', 'most', changesOf(size)], ['red', 'mostRed', changesOf(size)]];
  const failed = new Uint8Array(size);
  const lastFailed = new Float64Array(size).fill(-1e9);
  const result = boxes.map(() => ({ most: 0, mostRed: 0, area: 0, at: null }));
  let field = 0;
  let first = true;
  const note = (i, key, found, t) => {
    const r = result[box[i]];
    if (r) r[key] = Math.max(r[key], found);
    if (found <= MOST_CHANGES) return;
    lastFailed[i] = t;
    if (!r) return;
    r.at ??= [(i % width) - boxes[box[i]][0], ((i / width) | 0) - boxes[box[i]][1], Math.round(t)];
    if (!failed[i]) { failed[i] = 1; r.area += 1; }
  };
  const look = (rgba, t) => {
    for (let i = 0; i < size; i += 1) {
      const changed = see(i, [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]], first);
      for (const [kind, key, add] of kinds) if (changed[kind]) note(i, key, add(i, t), t);
    }
    first = false;
    field = Math.max(field, inOneField(lastFailed, width, t));
  };
  return { look, told: () => result.map((one) => ({ ...one })), field: () => field };
}
