/** Stands in for the invented framework at 3.2.0: `list()` sorts its rows. */
export const list = (rows, { limit = Infinity } = {}) => [...rows].sort().slice(0, limit);
