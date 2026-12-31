/** The same day `months` later, as YYYY-MM-DD; the last day of the month when that day does not exist. */
export function monthsLater(date, months) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}
