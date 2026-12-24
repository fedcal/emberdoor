/**
 * The window as the screens see it: its zoom, and whether it is in full screen. The main process decides and
 * tells; this file asks, and turns the wheel, a pinch and Escape into requests.
 */
import { createWheelSteps, USUAL_ZOOM, ZOOMS } from '../core/zoom.mjs';

let state = Object.freeze({ zoom: USUAL_ZOOM, zooms: ZOOMS, fullScreen: false });
const listeners = new Set();
const accept = (next) => { state = next; for (const listener of listeners) listener(); };

export const getWindow = () => state;
export const watchWindow = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };

/** `{ zoom: 'in' | 'out' | 'reset' | 125 }` or `{ fullScreen: true | false }`. The answer is what is so now. */
export async function changeWindow(request) {
  const reply = await window.foundry.ask('display.change', request);
  if (reply.ok) accept(reply.data);
}

/** Anything that closes with Escape by itself. It has the key first, and full screen stays. */
const OPEN = 'dialog[open], select:open, [popover]:popover-open, [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [aria-haspopup][aria-expanded=true]';

export function followWindow() {
  window.foundry.watch(accept);
  window.foundry.ask('display.read').then((reply) => { if (reply.ok) accept(reply.data); });

  const steps = createWheelSteps();
  // Chromium gives a pinch on a trackpad as a wheel with Control held.
  window.addEventListener('wheel', (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    const zoom = steps(event.deltaY, event.timeStamp);
    if (zoom) changeWindow({ zoom });
  }, { passive: false });

  // Read while the key goes down, before what is open has closed, and again after it had its turn.
  let wasOpen = false;
  window.addEventListener('keydown', (event) => { if (event.key === 'Escape') wasOpen = document.querySelector(OPEN) !== null; }, { capture: true });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.fullScreen && !wasOpen && !event.defaultPrevented && !event.repeat && !event.isComposing) changeWindow({ fullScreen: false });
  });
}
