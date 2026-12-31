/** Whole days an invoice is past its due date, 0 when it is not. Dates are YYYY-MM-DD. */
export function daysOverdue(due, today) {
  return Math.max(0, Math.round((Date.parse(today) - Date.parse(due)) / 86400000));
}
