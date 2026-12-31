// How long a row of the competitor register stays good: the owner's days, by type or by default.
export const after = (day, days) => new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);
export const expiryDaysOf = (doc, row) => doc?.expiryDays?.[row?.type] ?? doc?.expiryDays?.default;
