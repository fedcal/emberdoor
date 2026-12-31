/** Compare payments with invoices by number: what is missing, and the difference in cents over all invoices. */
export function reconcile(invoices, payments) {
  const paid = new Map();
  for (const p of payments) paid.set(p.number, (paid.get(p.number) ?? 0) + p.cents);
  const missing = invoices.filter((i) => !paid.has(i.number)).map((i) => i.number);
  const difference = invoices.reduce((sum, i) => sum + i.cents - (paid.get(i.number) ?? 0), 0);
  return { missing, difference };
}
