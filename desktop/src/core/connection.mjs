/**
 * The state of a platform, `{ state, why }`. "Connected" needs a check that was made: a value typed
 * in the configuration is not one. Today the app can check only Emberdoor: the plugin has to be there
 * and on, and `emberdoor doctor` has to pass in this project.
 */
const AFTER_CHECKS = {
  passed: { state: 'connected', why: 'checks-passed' },
  failed: { state: 'not-connected', why: 'checks-failed' },
};

export function connectionOf(id, { project, programs, doctor }) {
  if (id !== 'emberdoor') return { state: 'unchecked', why: 'no-check' };
  if (!project || !programs) return { state: 'unchecked', why: 'no-project' };
  const { state, enabled } = programs.emberdoor;
  if (state === 'absent') return { state: 'not-connected', why: 'plugin-absent' };
  if (state !== 'found') return { state: 'unchecked', why: 'no-claude' };
  if (!enabled) return { state: 'not-connected', why: 'plugin-off' };
  return AFTER_CHECKS[doctor?.verdict] ?? { state: 'unchecked', why: doctor ? 'checks-unclear' : 'checks-not-run' };
}
