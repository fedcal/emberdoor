/** How large the window is and where it goes. Sizes are what the system calls them after its own scaling. */
import { isZoom, USUAL_ZOOM } from './zoom.mjs';

/** The first time, and never less than. On a smaller screen both shrink to what the screen has free. */
export const OPENING = Object.freeze({ width: 1280, height: 800 });
export const MINIMUM = Object.freeze({ width: 960, height: 640 });

/** The width the screens have, after the zoom. */
const CLASSES = [[640, 'narrow'], [1024, 'medium']];
export const widthClassOf = (width) => CLASSES.find(([limit]) => width < limit)?.[1] ?? 'wide';

const FARTHEST = 100_000;
const isPlace = (v) => Number.isInteger(v) && Math.abs(v) <= FARTHEST;
const isBounds = (b) => [b?.x, b?.y, b?.width, b?.height].every(isPlace) && b.width > 0 && b.height > 0;
const between = (low, value, high) => Math.max(low, Math.min(value, high));
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/** What was remembered, or the default for each part that cannot be right. */
export function cleanWindow(raw) {
  const { zoom, bounds, maximized, fullScreen } = raw ?? {};
  return {
    zoom: isZoom(zoom) ? zoom : USUAL_ZOOM,
    bounds: isBounds(bounds) ? { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height } : null,
    maximized: maximized === true,
    fullScreen: fullScreen === true,
  };
}

/**
 * `{ bounds, minimum }` for a window, inside the screen that shows most of `saved`. `areas` is what each
 * screen has free, the main one first.
 */
export function placeWindow(saved, areas) {
  const [area] = areas.toSorted((a, b) => (saved ? overlap(saved, b) - overlap(saved, a) : 0));
  const minimum = { width: Math.min(MINIMUM.width, area.width), height: Math.min(MINIMUM.height, area.height) };
  const wanted = saved ?? OPENING;
  const width = between(minimum.width, wanted.width, area.width);
  const height = between(minimum.height, wanted.height, area.height);
  const middle = { x: area.x + Math.round((area.width - width) / 2), y: area.y + Math.round((area.height - height) / 2) };
  const { x, y } = saved ?? middle;
  return { bounds: { x: between(area.x, x, area.x + area.width - width), y: between(area.y, y, area.y + area.height - height), width, height }, minimum };
}
