/**
 * How large the interface is. Every way to change it goes through these steps: the keys, the wheel, a pinch,
 * the menu and the control in the page.
 */
export const ZOOMS = Object.freeze([80, 90, 100, 110, 125, 150, 175, 200]);
export const USUAL_ZOOM = 100;
/** From this zoom on the figures walk gently: at twice the size their walk would flash too much (WCAG 2.3.1). */
export const LARGE_ZOOM = 175;

export const isZoom = (value) => ZOOMS.includes(value);

/** The zoom after a request: `in`, `out`, `reset` or a value of the list. Null when it is none of these. */
export function nextZoom(current, request) {
  if (isZoom(request)) return request;
  if (request === 'reset') return USUAL_ZOOM;
  const step = { in: 1, out: -1 }[typeof request === 'string' ? request : ''];
  return typeof step === 'number' ? ZOOMS[ZOOMS.indexOf(current) + step] ?? current : null;
}

/**
 * What a key asks for. The sign decides, not the place of the key: plus is on its own key in Italy and needs
 * Shift in the United States, where the same key without Shift is accepted too. Zero is also known by its
 * place, because in France it needs Shift.
 */
export function zoomKey({ type, key, code, shift = false, control = false, alt = false, meta = false }, platform) {
  const held = platform === 'darwin' ? meta && !control : control && !meta;
  if (type !== 'keyDown' || !held || alt) return null;
  if (key === '+' || (key === '=' && code === 'Equal')) return 'in';
  if (key === '-') return 'out';
  if (key === '0' || code === 'Numpad0' || (code === 'Digit0' && !shift)) return 'reset';
  return null;
}

const STEP = 30;
const PAUSE_MS = 400;

/** Movements of a wheel or a pinch, added up into steps: a notch is one, a pinch is one for each `STEP`. */
export function createWheelSteps() {
  let sum = 0;
  let last = 0;
  return (delta, now) => {
    if (now - last > PAUSE_MS || Math.sign(delta) !== Math.sign(sum)) sum = 0;
    last = now;
    sum += delta;
    if (Math.abs(sum) < STEP) return null;
    const direction = sum < 0 ? 'in' : 'out';
    sum = 0;
    return direction;
  };
}
