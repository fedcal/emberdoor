/**
 * The whole update, with everything that touches the world given from outside: the feed, the check of
 * its signature, the downloads, the way to install, what is stored. `changed()` is called at each step of a
 * check, so that nobody has to keep asking. Nothing here restarts on its own.
 */
import { runCheck } from './check.mjs';
import { CHANNELS } from './manifest.mjs';
import { createPrefs } from './prefs.mjs';
import { UpdateProblem } from './problem.mjs';

const EMPTY = Object.freeze({ phase: 'idle', reason: null, version: null, notes: null, withdrawn: false });

export function createUpdater(ports) {
  const { current, off, busy, store, install, log, changed = () => {} } = ports;
  // A beta build follows the beta channel until the person chooses.
  const prefs = createPrefs(store, ports.current.includes('-') ? 'beta' : 'stable');
  let result = EMPTY;
  let ready = null;
  let running = null;
  const set = (next) => { result = { ...EMPTY, ...next }; changed(); };

  async function attempt(manual) {
    await prefs.load();
    const reason = off();
    if (reason) { set({ phase: 'off', reason }); return; }
    if (!manual && !prefs.get().enabled) return;
    ready = null;
    try { ready = await runCheck(ports, prefs, { manual, set }); } catch (error) {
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
    /** The verified file, once there is one. */
    file: () => ready,
    check({ manual = false } = {}) {
      running ??= attempt(manual).finally(() => { running = null; });
      return running;
    },
    async change({ enabled, channel } = {}) {
      await prefs.load();
      const next = { ...(typeof enabled === 'boolean' ? { enabled } : {}), ...(CHANNELS.includes(channel) ? { channel } : {}) };
      if (next.channel && next.channel !== prefs.get().channel) { ready = null; set({}); }
      await prefs.keep(next);
    },
    /** Only when the person says so, and never in the middle of something being saved or approved. */
    async restart({ unsaved = false } = {}) {
      if (result.phase !== 'ready' || !ready) return { refused: 'not-ready' };
      if (busy()) return { refused: 'busy' };
      if (unsaved) return { refused: 'unsaved' };
      await install.apply(ready, result.version);
      return { refused: null };
    },
  });
}
