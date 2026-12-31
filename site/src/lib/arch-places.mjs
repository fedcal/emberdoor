// Where the names of the departments stand on the arches of the home page (components/Stage.astro), so that no
// name covers another (#446). Pure: site/test/stage-labels.test.mjs checks it without a build.

/** The narrowest picture, in CSS pixels, that carries the names. Below it they stand under the picture (home.css). */
export const NARROWEST = 620;
/** The picture is drawn on a grid of 600 x 480. An arch is two legs of 90 and a half circle around (300, 330). */
const GRID = 600;
export const X = 300;
const Y = 330;
const LEG = 90;
const FLOOR = Y + LEG;
/** How far from the foot of an arch the first and the last name stand. */
const FOOT = 12;
const round = (n) => Math.round(n * 10) / 10;

/** The height of a name with its frame, and its width: a little more than the letters measure at 15 px. */
const HIGH = 33;
const letter = (c) => ('mw'.includes(c) ? 13 : 'iljtfr'.includes(c) ? 5.5 : 8.7);
export const wide = (name) => 28 + [...name].reduce((sum, c) => sum + letter(c), 0);

export const rail = (r) => `M${X - r} ${FLOOR}V${Y}a${r} ${r} 0 0 1 ${2 * r} 0V${FLOOR}`;

/** The point at a distance `d` along an arch of radius `r`, from the left foot. */
function at(r, d) {
  const half = Math.PI * r;
  if (d < LEG) return { x: X - r, y: FLOOR - d };
  if (d > LEG + half) return { x: X + r, y: Y + (d - LEG - half) };
  const a = Math.PI - (d - LEG) / r;
  return { x: X + r * Math.cos(a), y: Y - r * Math.sin(a) };
}

/** Whether two names, `{ name, x, y }` on the grid, come closer than `gap` pixels in a picture `width` wide. */
export function meet(a, b, width = NARROWEST, gap = 0) {
  const scale = width / GRID;
  return Math.abs(a.x - b.x) * scale < (wide(a.name) + wide(b.name)) / 2 + gap && Math.abs(a.y - b.y) * scale < HIGH + gap;
}

/** Each name as near to the one before as `gap` lets it, or null when the arch is too short. */
function walk(names, r, gap) {
  const last = 2 * LEG + Math.PI * r - FOOT;
  return names.reduce((put, name) => {
    if (!put) return null;
    for (let d = put.at(-1)?.d ?? FOOT; d <= last; d += 0.5) {
      const place = { name, d, ...at(r, d) };
      if (!put.some((other) => meet(place, other, NARROWEST, gap))) return [...put, place];
    }
    return null;
  }, []);
}
/** The names on an arch of radius `r`, with the same gap between neighbours and the widest that fits. */
export function spread(names, r) {
  let [low, high] = [0, 80];
  let best = walk(names, r, low);
  if (!best) throw new Error(`the arch of radius ${r} is too short for ${names.length} names: change its radius or NARROWEST in site/src/lib/arch-places.mjs`);
  while (high - low > 0.05) {
    const gap = (low + high) / 2;
    const put = walk(names, r, gap);
    if (put) [low, best] = [gap, put];
    else high = gap;
  }
  return best.map(({ name, x, y }) => ({ name, x: round(x), y: round(y) }));
}

/** The two arches: the crafts outside, the company inside. */
export function archPlaces(groups) {
  const names = (id) => groups.find((g) => g.id === id)?.plugins ?? [];
  return [
    { r: 250, places: spread([...names('technical'), ...names('social')], 250) },
    { r: 152, places: spread([...names('economic'), ...names('knowledge')], 152) },
  ];
}
