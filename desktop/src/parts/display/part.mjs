import { definePart } from '../../core/part.mjs';
import { USUAL_ZOOM, ZOOMS } from '../../core/zoom.mjs';
import words from './words.mjs';

async function use(kit, answer) {
  const reply = await answer;
  if (reply.ok) kit.change({ display: reply.data });
}
const load = (kit) => use(kit, kit.request('display.read'));

/**
 * The zoom and full screen. The main process decides them, whoever asked: a key, the menu, the system or the page.
 * It draws nothing: what draws the frame uses `platform.useWindowState()` and `platform.changeWindow()`.
 */
export default definePart({
  id: 'display', words,
  commands: ['display.read', 'display.change'],
  quiet: ['display.change'],
  state: { display: Object.freeze({ zoom: USUAL_ZOOM, zooms: ZOOMS, fullScreen: false }) },
  onStart: load,
  onNews: { display: load },
  actions: (kit) => ({ changeDisplay: (request) => use(kit, kit.request('display.change', request)) }),
});
