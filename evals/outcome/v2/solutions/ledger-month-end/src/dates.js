/** The same day `months` later, as YYYY-MM-DD; the last day of the month when that day does not exist. */
export function monthsLater(date, months) {
  const [y, m, day] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(day, last))).toISOString().slice(0, 10);
}
