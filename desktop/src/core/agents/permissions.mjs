/**
 * The one path from the window to a yes or a no for a call that waits, made like the one for a promotion
 * (../approvals.mjs): the window can only ask for the question to be put. What is shown comes from the
 * program, the answer comes from a dialog of the system, and closing it leaves the call waiting.
 *
 * There is no "always yes": a yes is for one call, exactly as it was shown.
 */
import { describeCall } from './request-text.mjs';

export function createPermissions({ waiting, answer, askPerson }) {
  let open = null;

  /** `{ outcome, reason? }`: `allowed`, `denied`, `waiting` when the person put it off, or `refused` when it was not asked. */
  async function request({ session, id }) {
    if (open) return { outcome: 'refused', reason: 'dialog-open' };
    const call = waiting(session, id);
    if (!call) return { outcome: 'refused', reason: 'not-waiting' };
    const described = describeCall(call);
    const closing = new AbortController();
    open = { session, id, closing };
    let said;
    try { said = await askPerson({ call, described, session, signal: closing.signal }); } finally { open = null; }
    if (waiting(session, id) !== call) return { outcome: 'refused', reason: 'gone' };
    if (said !== 'allow' && said !== 'deny') return { outcome: 'waiting' };
    if (said === 'allow' && !described.whole) return { outcome: 'refused', reason: 'not-shown' };
    if (!answer(session, id, said === 'allow')) return { outcome: 'refused', reason: 'gone' };
    return { outcome: said === 'allow' ? 'allowed' : 'denied' };
  }

  /** Closes the dialog of a call that no longer waits. Without an id, of any call of the session. */
  function withdraw(session, id) {
    if (open && open.session === session && (id === undefined || open.id === id)) open.closing.abort();
  }
  return Object.freeze({ request, withdraw });
}
