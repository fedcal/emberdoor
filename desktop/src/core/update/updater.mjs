/**
 * The whole update, with everything that touches the world given from outside: the feed, the check of
 * its signature, the downloads, the way to install, what is stored. `changed()` is called at each step of a
 * check, so that nobody has to keep asking. Nothing here restarts on its own.
 */
import { runCheck } from './check.mjs';
import { createHeld } from './held.mjs';
import { CHANNELS } from './manifest.mjs';
import { createPrefs } from './prefs.mjs';
import { UpdateProblem } from './problem.mjs';

const EMPTY = Object.freeze({ phase: 'idle', reason: null, version: null, notes: null, withdrawn: false });

const known = ({ enabled, channel } = {}) => ({ ...(typeof enabled === 'boolean' ? { enabled } : {}), ...(CHANNELS.includes(channel) ? { channel } : {}) });

/** Why the app does not restart now, or null. It is asked after the file was compared, which takes a moment. */
function stopped({ there, busy, unsaved }) {
  if (!there) return { refused: 'not-ready' };
  if (busy()) return { refused: 'busy' };
  return unsaved ? { refused: 'unsaved' } : null;
}

export function createUpdater(ports) {
  const { current, off, busy, store, downloads, install, log, changed = () => {} } = ports;
  // A beta build follows the beta channel until the person chooses.
  const prefs = createPrefs(store, ports.current.includes('-') ? 'beta' : 'stable');
  let result = EMPTY;
  let running = null;
  const set = (next) => { result = { ...EMPTY, ...next }; changed(); };
  const ready = createHeld({ downloads, log, onChanged: () => set({ phase: 'failed', reason: 'damaged', version: result.version }) });

  async function attempt(manual) {
    await prefs.load();
    const reason = off();
    if (reason) { set({ phase: 'off', reason }); return; }
    if (!manual && !prefs.get().enabled) return;
    ready.hold(null);
    try { ready.hold(await runCheck(ports, prefs, { manual, set })); } catch (error) {
      if (!(error instanceof UpdateProblem)) log(error);
      set({ phase: 'failed', reason: error instanceof UpdateProblem ? error.reason : 'unexpected', version: result.version });
    }
  }

  return Object.freeze({
    load: prefs.load,
    state() {
      const reason = off();
      const { enabled, channel } = prefs.get();
      return { ...result, ...(reason ? { phase: 'off', reason } : {}), current, enabled, channel };
    },
    /** The verified file, once there is one, compared again just now. */
    file: ready.path,
    check({ manual = false } = {}) {
      running ??= attempt(manual).finally(() => { running = null; });
      return running;
    },
    async change(asked) {
      await prefs.load();
      const next = known(asked);
      if (next.channel && next.channel !== prefs.get().channel) { ready.hold(null); set({}); }
      await prefs.keep(next);
    },
    /** Only when the person says so, and never in the middle of something being saved or approved. */
    async restart({ unsaved = false } = {}) {
      const path = await ready.path();
      const stop = stopped({ there: path !== null && result.phase === 'ready', busy, unsaved });
      if (stop) return stop;
      await install.apply(path, result.version);
      return { refused: null };
    },
  });
}
