/**
 * Flashes as WCAG 2.3.1 defines them, pixel by pixel. A change is 10% or more of the greatest relative luminance, with
 * the darker side under 0.80; two opposing changes are a flash, so more than three flashes in one second are seven changes.
 * A change that involves a saturated red counts by its chromaticity (more than 0.2 in the CIE 1976 diagram). The size of
 * what flashes is told apart and excuses nothing here. Pure: the pixels and the moment are given.
 */
export const MOST_CHANGES = 6;
const linear = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

/** `boxes` are `[x, y, width, height]`, one for each thing told apart. `look(rgba, ms)` takes the next picture. */
export function flashCounter(width, height, boxes) {
  const size = width * height;
  const box = new Int16Array(size).fill(-1);
  boxes.forEach(([x, y, w, h], i) => {
    for (let row = Math.max(0, y | 0); row < Math.min(height, y + h); row += 1) for (let column = Math.max(0, x | 0); column < Math.min(width, x + w); column += 1) box[row * width + column] = i;
  });
  const track = () => ({ times: new Float64Array(size * 7).fill(-1e9), count: new Uint32Array(size) });
  const light = track();
  const red = track();
  const [direction, high, low, us, vs, reds] = [new Int8Array(size), new Float32Array(size), new Float32Array(size), new Float32Array(size), new Float32Array(size), new Uint8Array(size)];
  const failed = new Uint8Array(size);
  const result = boxes.map(() => ({ most: 0, mostRed: 0, area: 0 }));
  let first = true;
  /** Notes a change, and says how many this pixel had in the last second. */
  const changes = ({ times, count }, i, t) => {
    times[i * 7 + (count[i] % 7)] = t;
    count[i] += 1;
    let within = 0;
    for (let j = 0; j < Math.min(7, count[i]); j += 1) if (t - times[i * 7 + j] <= 1000) within += 1;
    return within;
  };
  const note = (r, key, i, found) => {
    r[key] = Math.max(r[key], found);
    if (found > MOST_CHANGES && !failed[i]) { failed[i] = 1; r.area += 1; }
  };
  const look = (rgba, t) => {
    for (let i = 0; i < size; i += 1) {
      if (box[i] < 0) continue;
      const R = linear[rgba[i * 4]]; const G = linear[rgba[i * 4 + 1]]; const B = linear[rgba[i * 4 + 2]];
      const L = 0.2126 * R + 0.7152 * G + 0.0722 * B;
      const d = 0.4124 * R + 0.3576 * G + 0.1805 * B + 15 * L + 3 * (0.0193 * R + 0.1192 * G + 0.9505 * B) || 1;
      const u = (4 * (0.4124 * R + 0.3576 * G + 0.1805 * B)) / d; const v = (9 * L) / d;
      const isRed = R + G + B > 0.02 && R / (R + G + B) >= 0.8 ? 1 : 0;
      if (first) { high[i] = L; low[i] = L; us[i] = u; vs[i] = v; reds[i] = isRed; continue; }
      let change = false;
      if (direction[i] >= 0) {
        if (L > high[i]) high[i] = L;
        else if (high[i] - L >= 0.1 && L < 0.8) { direction[i] = -1; low[i] = L; change = true; }
      }
      if (!change && direction[i] <= 0) {
        if (L < low[i]) low[i] = L;
        else if (L - low[i] >= 0.1 && low[i] < 0.8) { direction[i] = 1; high[i] = L; change = true; }
      }
      if (change) note(result[box[i]], 'most', i, changes(light, i, t));
      if ((isRed || reds[i]) && Math.hypot(u - us[i], v - vs[i]) > 0.2) {
        us[i] = u; vs[i] = v; reds[i] = isRed;
        note(result[box[i]], 'mostRed', i, changes(red, i, t));
      }
    }
    first = false;
  };
  return { look, told: () => result.map((one) => ({ ...one })) };
}
