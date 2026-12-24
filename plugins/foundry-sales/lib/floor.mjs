// The lowest price a customer can reach by combining offers. Pure functions.
//
// Two offers combine when either names the other in stacksWith and their days overlap. The worst
// order for the seller is assumed: percentages first, amounts after. Nothing is rounded, so a price
// that only a shop's rounding would lift to the floor is reported.

export const overlap = (a, b) => a.starts <= b.ends && b.starts <= a.ends;
const stacks = (a, b) => (a.stacksWith ?? []).includes(b.id) || (b.stacksWith ?? []).includes(a.id);

/** Every largest set of offers that may all be combined (Bron-Kerbosch). Intervals that overlap two by two share a day. */
export function combinations(offers) {
  const linked = (a, b) => a !== b && stacks(a, b) && overlap(a, b);
  const out = [];
  const grow = (set, open, done) => {
    if (!open.length && !done.length) { out.push(set); return; }
    let rest = open;
    let seen = done;
    for (const o of open) {
      grow([...set, o], rest.filter((x) => linked(o, x)), seen.filter((x) => linked(o, x)));
      rest = rest.filter((x) => x !== o);
      seen = [...seen, o];
    }
  };
  if (offers.length) grow([], offers, []);
  return out;
}

export function priceAfter(price, offers) {
  const percent = offers.filter((o) => o.kind === 'percent').reduce((p, o) => (p * (100 - o.value)) / 100, price);
  return Math.max(0, offers.filter((o) => o.kind === 'amount').reduce((p, o) => p - o.value, percent));
}

/** { price, offers[] } of the cheapest combination for one price-book row. */
export function lowest(entry, offers) {
  const mine = offers.filter((o) => o.products.includes(entry.product) && (o.kind === 'percent' || o.currency === entry.currency));
  return combinations(mine).reduce(
    (best, set) => { const price = priceAfter(entry.price, set); return price < best.price ? { price, offers: set.map((o) => o.id) } : best; },
    { price: entry.price, offers: [] },
  );
}
