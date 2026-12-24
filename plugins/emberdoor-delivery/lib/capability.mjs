/** The shape of one part of the report, described in capabilities.mjs, and who may do it. */
export const has = (o, dotted) => {
  const v = dotted.split('.').reduce((at, k) => at?.[k], o);
  return v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0);
};

export const cap = (id, state, doneBy, extra = {}) => ({
  id, state, finding: false, doneBy, missing: [], notFound: [], needs: null, reason: null, accounts: [], notes: [], plan: null, ...extra,
});

export const platform = (id, name) => ({ kind: 'platform', id, name });
export const EMBERDOOR = Object.freeze({ kind: 'emberdoor', id: 'emberdoor', name: 'Emberdoor' });
export const PERSON = Object.freeze({ kind: 'person', id: 'person', name: 'a person, by hand' });
export const NOBODY = Object.freeze({ kind: 'nobody', id: 'nobody', name: 'nobody' });
