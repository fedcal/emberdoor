/**
 * What will cost the user money, and where it can be stopped (REQ-DELIV-066). Node standard library only.
 * Emberdoor pays nothing, counts nothing and receives nothing: every line names whose account it is.
 */

/** @returns {{ what: string, limit: string|null, note: string, page: string|null }[]} */
export function costNotes(t, { platforms, isPrivate = null }) {
  const out = [];
  const forge = t.forge && platforms.forge[t.forge.provider];
  if (forge) {
    out.push({
      what: `${forge.ci} minutes`,
      limit: null,
      note: `${isPrivate === false ? 'The repository is public: see the plan facts for what is free. ' : ''}` +
        'Paid by your account. This check did not read whether a budget is set: set one that stops usage on the platform. Emberdoor does not count minutes.',
      page: forge.budgetPage,
    });
    out.push({
      what: forge.agentCost, limit: null,
      note: 'Spent on the vendor\'s side. Emberdoor cannot see it and cannot stop it.', page: null,
    });
  }
  const usd = t.limits?.modelUsdPerRun;
  out.push({
    what: 'model use, when a command of Emberdoor starts Claude Code',
    limit: usd === undefined ? null : `${usd} USD a run`,
    note: usd === undefined
      ? 'No limits.modelUsdPerRun: a run with nobody to ask will not start.'
      : 'Passed to Claude Code as --max-budget-usd. It is an estimate and not the bill, and the spend can pass it.',
    page: null,
  });
  return out;
}
