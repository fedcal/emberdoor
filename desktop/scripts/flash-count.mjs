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

/** `boxes` are `[x, y, width, height]`, one for each thing told apart. `look(rgba, ms)` takes the next picture. */
export function flashCounter(width, height, boxes) {
  const size = width * height;
  const box = new Int16Array(size).fill(-1);
  boxes.forEach(([x, y, w, h], i) => {
    for (let row = Math.max(0, y | 0); row < Math.min(height, y + h); row += 1) for (let column = Math.max(0, x | 0); column < Math.min(width, x + w); column += 1) box[row * width + column] = i;
  });
  const track = () => ({ times: new Float64Array(size * KEPT).fill(-1e9), count: new Uint32Array(size) });
  const light = track();
  const red = track();
  const [direction, high, low, us, vs, reds] = [new Int8Array(size), new Float32Array(size), new Float32Array(size), new Float32Array(size), new Float32Array(size), new Uint8Array(size)];
  const failed = new Uint8Array(size);
  const lastFailed = new Float64Array(size).fill(-1e9);
  let field = 0;
  /* Half a field to a cell: any field lies inside some block of three by three of them. */
  const [across, down] = [Math.ceil(width / (FIELD.width / 2)), Math.ceil(height / (FIELD.height / 2))];
  /** The most pixels that failed in the last second inside one block of two by two cells, one field. */
  const inOneField = (t) => {
    const cells = new Uint32Array(across * down);
    for (let i = 0; i < size; i += 1) if (t - lastFailed[i] <= 1000) cells[Math.floor((i % width) / (FIELD.width / 2)) + across * Math.floor(Math.floor(i / width) / (FIELD.height / 2))] += 1;
    const at = (x, y) => (x < across && y < down ? cells[x + across * y] : 0);
    return Math.max(...[...cells.keys()].map((n) => { const [x, y] = [n % across, Math.floor(n / across)]; return at(x, y) + at(x + 1, y) + at(x, y + 1) + at(x + 1, y + 1); }));
  };
  const result = boxes.map(() => ({ most: 0, mostRed: 0, area: 0, at: null }));
  let first = true;
  /** Notes a change, and says how many this pixel had in the last second. */
  const changes = ({ times, count }, i, t) => {
    times[i * KEPT + (count[i] % KEPT)] = t;
    count[i] += 1;
    let within = 0;
    for (let j = 0; j < Math.min(KEPT, count[i]); j += 1) if (t - times[i * KEPT + j] <= 1000) within += 1;
    return within;
  };
  const note = (r, key, i, found, t) => {
    if (found > MOST_CHANGES && r.at === null) r.at = [(i % width) - boxes[box[i]][0], ((i / width) | 0) - boxes[box[i]][1], Math.round(t)];
    r[key] = Math.max(r[key], found);
    if (found > MOST_CHANGES) lastFailed[i] = t;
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
      if (change) note(result[box[i]], 'most', i, changes(light, i, t), t);
      if ((isRed || reds[i]) && Math.hypot(u - us[i], v - vs[i]) > 0.2) {
        us[i] = u; vs[i] = v; reds[i] = isRed;
        note(result[box[i]], 'mostRed', i, changes(red, i, t), t);
      }
    }
    first = false;
    field = Math.max(field, inOneField(t));
  };
  return { look, told: () => result.map((one) => ({ ...one })), field: () => field };
}
