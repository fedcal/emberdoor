/**
 * The names a project gives to the states and the environments of the cycle. A label is shown beside the
 * state and never replaces it: the states are the same for every project, because programs read them.
 */
export const stateLabel = (tenant, kind, state) => tenant?.stateLabels?.find((l) => l.kind === kind && l.state === state)?.label ?? null;
export const environmentLabel = (tenant, id) => tenant?.environments.find((e) => e.id === id)?.label ?? null;
