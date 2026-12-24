/**
 * The window as the screens see it: its zoom, and whether it is in full screen. The state is the session's
 * (src/parts/display); this file turns the wheel, a pinch and Escape into requests, and says when closing would
 * lose something.
 */
import { createWheelSteps } from '../core/zoom.mjs';

let session = null;
export const getWindow = () => session.getState().display;
export const watchWindow = (listener) => session.subscribe(listener);
/** `{ zoom: 'in' | 'out' | 'reset' | 125 }` or `{ fullScreen: true | false }`. */
export const changeWindow = (request) => session.changeDisplay(request);

/** Anything that closes with Escape by itself. It has the key first, and full screen stays. */
const OPEN = 'dialog[open], select:open, [popover]:popover-open, [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [aria-haspopup][aria-expanded=true]';

/** Once, before the first page is drawn. */
export function followWindow(given) {
  session = given;
  const steps = createWheelSteps();
  // Chromium gives a pinch on a trackpad as a wheel with Control held.
  window.addEventListener('wheel', (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    const zoom = steps(event.deltaY, event.timeStamp);
    if (zoom) changeWindow({ zoom });
  }, { passive: false });

  // The main process asks the person, whether the window, the app or the computer is being closed.
  window.addEventListener('beforeunload', (event) => { if (session.getState().unsaved) event.preventDefault(); });

  // Read while the key goes down, before what is open has closed, and again after it had its turn.
  let wasOpen = false;
  window.addEventListener('keydown', (event) => { if (event.key === 'Escape') wasOpen = document.querySelector(OPEN) !== null; }, { capture: true });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && getWindow().fullScreen && !wasOpen && !event.defaultPrevented && !event.repeat && !event.isComposing) changeWindow({ fullScreen: false });
  });
}
