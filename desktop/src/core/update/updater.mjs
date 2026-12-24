/**
 * The whole update, with everything that touches the world given from outside: the feed, the check of
 * its signature, the downloads, the way to install, what is stored. `changed()` is called at each step of a
 * check, so that nobody has to keep asking. Nothing here restarts on its own.
 */
import { createChecks } from './checks.mjs';
import { createHeld } from './held.mjs';
import { CHANNELS } from './manifest.mjs';
import { createPrefs } from './prefs.mjs';

const EMPTY = Object.freeze({ phase: 'idle', reason: null, version: null, notes: null, withdrawn: false, asOf: null });

/** Of what is asked, the choices that exist and are not made already. */
const newIn = ({ enabled, channel } = {}, now) => ({
  ...(typeof enabled === 'boolean' && enabled !== now.enabled ? { enabled } : {}),
  ...(CHANNELS.includes(channel) && channel !== now.channel ? { channel } : {}),
});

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
  const set = (next) => { result = { ...EMPTY, ...next }; changed(); };
  const ready = createHeld({ downloads, log, onChanged: () => set({ phase: 'failed', reason: 'damaged', version: result.version }) });
  const checks = createChecks(ports, prefs, { set, ready, version: () => result.version });

  return Object.freeze({
    load: prefs.load,
    state() {
      const reason = off();
      const { enabled, channel } = prefs.get();
      return { ...result, ...(reason ? { phase: 'off', reason } : {}), current, enabled, channel };
    },
    /** The verified file, once there is one, compared again just now. */
    file: ready.path,
    check: checks.check,
    async change(asked) {
      await prefs.load();
      const next = newIn(asked, prefs.get());
      // Where nothing is ever looked for there is nothing to choose, and the page offers no choice.
      if (off() || Object.keys(next).length === 0) return;
      if (next.channel) checks.forget();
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
