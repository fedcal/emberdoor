/**
 * The one path from the window to a decision.
 *
 * The window can only ask. What is put in front of the person comes from the cycle, not from the
 * window, and the answer comes from a dialog of the operating system that no page can press. The
 * decision is refused when what was shown has changed while the dialog was open.
 *
 * What this does not stop: a program running as the same person that drives the mouse and keyboard,
 * or that replaces this app. For production, the repository host's own approval, tied to a signed-in
 * account, has to be what lets the release through (docs/threat-model.md, T1).
 */
export const DECISIONS = Object.freeze(['approve', 'reject']);

/** True only when the cycle names the platform; anything else counts as not enforced. */
export const isEnforced = (promotion) => typeof promotion.enforcedBy === 'string' && promotion.enforcedBy !== '';

/** Where a person decides on a promotion that a platform holds: an https address, or null. */
export function platformPage(promotion) {
  if (!promotion || !isEnforced(promotion) || typeof promotion.page !== 'string' || !URL.canParse(promotion.page)) return null;
  const url = new URL(promotion.page);
  return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
}

export function createApprovals({ read, decide, askPerson, person }) {
  let open = false;
  const waiting = (id) => read().promotions.find((p) => p.id === id && p.status === 'waiting');

  function refusal(promotion, decision) {
    if (!promotion) return 'not-waiting';
    if (isEnforced(promotion)) return 'on-platform';
    if (decision !== 'approve') return null;
    if (promotion.blockers.length > 0) return 'blocked';
    return promotion.requestedBy === person ? 'own-request' : null;
  }

  /** `{ outcome, reason? }`: outcome is `decided`, `cancelled` or `refused`. */
  async function request({ id, decision }) {
    if (!DECISIONS.includes(decision)) return { outcome: 'refused', reason: 'unknown-decision' };
    if (open) return { outcome: 'refused', reason: 'dialog-open' };
    const shown = waiting(id);
    const reason = refusal(shown, decision);
    if (reason) return { outcome: 'refused', reason };
    open = true;
    try {
      if ((await askPerson({ promotion: shown, decision, person, demo: read().source === 'demo' })) !== true) return { outcome: 'cancelled' };
      if (waiting(id)?.revision !== shown.revision) return { outcome: 'refused', reason: 'changed' };
      await decide({ id, revision: shown.revision, decision, person });
      return { outcome: 'decided' };
    } finally { open = false; }
  }

  /** The page of a waiting promotion. Opening it decides nothing. */
  const pageOf = (id) => platformPage(waiting(id));

  return { request, pageOf };
}
