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
 * The most pixels that failed in the last second inside one field, at every place it can lie in a rectangle of the
 * picture: the pixels of each column in the rows of the field are kept while it moves down, and their sum over its
 * columns while it moves across. Exact, so never too low. A rectangle smaller than a field is all in one.
 */
function inOneField(lastFailed, width, t, [left, top, wide, high], field) {
  const failing = (i) => (t - lastFailed[i] <= 1000 ? 1 : 0);
  const column = new Int32Array(wide);
  let most = 0;
  for (let y = 0; y < high; y += 1) {
    const row = (top + y) * width + left;
    let sum = 0;
    for (let x = 0; x < wide; x += 1) {
      column[x] += failing(row + x) - (y >= field.height ? failing(row + x - field.height * width) : 0);
      sum += column[x] - (x >= field.width ? column[x - field.width] : 0);
      if (sum > most) most = sum;
    }
  }
  return most;
}

/** `[x, y, width, height]` in whole pixels, inside the picture. */
function within([x, y, w, h], width, height) {
  const [left, top] = [Math.max(0, x | 0), Math.max(0, y | 0)];
  return [left, top, Math.max(0, Math.min(width, Math.ceil(x + w)) - left), Math.max(0, Math.min(height, Math.ceil(y + h)) - top)];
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
 * `boxes` are `[x, y, width, height]`, one for each thing told apart. `look(rgba, ms)` takes the next picture. The field
 * of view counts every pixel, in a box or not; `told()` says for each box the worst field inside it. A picture drawn
 * smaller is measured with a field that is as much smaller.
 */
export function flashCounter(width, height, boxes, field = FIELD) {
  const size = width * height;
  const box = boxesOf(width, height, boxes);
  const see = eyeOf(size);
  const kinds = [['light', 'most', changesOf(size)], ['red', 'mostRed', changesOf(size)]];
  const failed = new Uint8Array(size);
  const lastFailed = new Float64Array(size).fill(-1e9);
  const result = boxes.map(() => ({ most: 0, mostRed: 0, area: 0, field: 0, at: null }));
  const rects = boxes.map((one) => within(one, width, height));
  /* A pixel as it was in the last picture cannot have changed: it is not looked at again. */
  const before = new Uint32Array(size);
  let worst = 0;
  let latest = -1e9;
  let first = true;
  const note = (i, key, found, t) => {
    const r = result[box[i]];
    if (r) r[key] = Math.max(r[key], found);
    if (found <= MOST_CHANGES) return;
    lastFailed[i] = t;
    latest = t;
    if (!r) return;
    r.at ??= [(i % width) - boxes[box[i]][0], ((i / width) | 0) - boxes[box[i]][1], Math.round(t)];
    if (!failed[i]) { failed[i] = 1; r.area += 1; }
  };
  const look = (rgba, t) => {
    const pixels = new Uint32Array(rgba.buffer, rgba.byteOffset, size);
    for (let i = 0; i < size; i += 1) {
      if (!first && pixels[i] === before[i]) continue;
      before[i] = pixels[i];
      const changed = see(i, [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]], first);
      for (const [kind, key, add] of kinds) if (changed[kind]) note(i, key, add(i, t), t);
    }
    first = false;
    if (t - latest > 1000) return;
    worst = Math.max(worst, inOneField(lastFailed, width, t, [0, 0, width, height], field));
    result.forEach((one, i) => { if (one.area > one.field) one.field = Math.max(one.field, inOneField(lastFailed, width, t, rects[i], field)); });
  };
  return { look, told: () => result.map((one) => ({ ...one })), field: () => worst };
}
