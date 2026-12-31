/**
 * The one path from the window to a decision.
 *
 * The window can only ask. What is put in front of the person comes from the cycle, not from the
 * window, and the answer comes from a dialog of the operating system that no page can press. The
 * decision is refused when what was shown has changed while the dialog was open.
 *
 * The app knows only the name of an account on this computer. It does not compare it with who asked for
 * the promotion or who may approve it: those are people on a platform, and the platform compares them.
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

/** The host of an address, to show beside what opens it; empty when it is not an address. */
export const hostOf = (address) => (typeof address === 'string' && URL.canParse(address) ? new URL(address).host : '');

/** `read` and `decide` may take their time. A cycle that cannot be read decides nothing. */
export function createApprovals({ read, decide, askPerson, person }) {
  let open = false;
  /** The cycle now and the promotion that waits in it; `cycle` is null when it cannot be read. */
  async function look(id) {
    try {
      const cycle = await read();
      return { cycle, promotion: cycle.promotions.find((p) => p.id === id && p.status === 'waiting') };
    } catch { return { cycle: null, promotion: undefined }; }
  }

  function refusal({ cycle, promotion }, decision) {
    if (!cycle) return 'unreadable';
    if (!promotion) return 'not-waiting';
    if (isEnforced(promotion)) return 'on-platform';
    return decision === 'approve' && promotion.blockers.length > 0 ? 'blocked' : null;
  }

  async function ask({ id, decision }) {
    const before = await look(id);
    const reason = refusal(before, decision);
    if (reason) return { outcome: 'refused', reason };
    const { cycle, promotion: shown } = before;
    const demo = cycle.source === 'demo';
    // The example has a person of its own: the account of this computer is not written into invented data.
    const who = demo ? shown.viewer ?? person : person;
    if ((await askPerson({ promotion: shown, decision, person: who, demo })) !== true) return { outcome: 'cancelled' };
    const now = await look(id);
    if (!now.cycle) return { outcome: 'refused', reason: 'unreadable' };
    if (now.promotion?.revision !== shown.revision) return { outcome: 'refused', reason: 'changed' };
    await decide({ id, revision: shown.revision, decision, person: who });
    return { outcome: 'decided' };
  }

  /** `{ outcome, reason? }`: outcome is `decided`, `cancelled` or `refused`. */
  async function request({ id, decision }) {
    if (!DECISIONS.includes(decision)) return { outcome: 'refused', reason: 'unknown-decision' };
    if (open) return { outcome: 'refused', reason: 'dialog-open' };
    open = true;
    try { return await ask({ id, decision }); } finally { open = false; }
  }

  /** The page of a waiting promotion. Opening it decides nothing. */
  const pageOf = async (id) => platformPage((await look(id)).promotion);

  return { request, pageOf };
}
