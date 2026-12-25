/** The first `most` of a list, and how many come after them: what is not shown is always counted. */
export const firstOf = (list, most) => ({ first: list.slice(0, most), more: Math.max(0, list.length - most) });
