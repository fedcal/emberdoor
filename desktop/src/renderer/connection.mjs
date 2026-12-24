/**
 * The state of a platform, `{ state, why }`. "Connected" needs a check that was made: a value typed
 * in the configuration is not one. Today the app can check only the Foundry plugin.
 */
export function connectionOf(id, { project, programs }) {
  if (id !== 'foundry') return { state: 'unchecked', why: 'no-check' };
  if (!project || !programs) return { state: 'unchecked', why: 'no-project' };
  const { state, enabled } = programs.foundry;
  if (state === 'absent') return { state: 'not-connected', why: 'plugin-absent' };
  if (state !== 'found') return { state: 'unchecked', why: 'no-claude' };
  return enabled ? { state: 'connected', why: 'plugin-found' } : { state: 'not-connected', why: 'plugin-off' };
}
