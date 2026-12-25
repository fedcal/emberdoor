// The lowest price a customer can reach by combining offers. Pure functions.
//
// Two offers combine when either names the other in stacksWith and their days overlap. The worst
// order for the seller is assumed: percentages first, amounts after. How two percentages combine is
// the shop's, so it is asked, never assumed. Nothing is rounded, so a price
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

export const COMBINATIONS = ['added', 'one-after-another'];
/** Above this many offers that stack, the sets to compare grow too fast to try them all. */
export const MAX_STACKING = 16;

/** `how` says what the shop does with two percentages: their sum, or one on what the other left. */
export function priceAfter(price, offers, how = 'added') {
  const percents = offers.filter((o) => o.kind === 'percent');
  const percent = how === 'added'
    ? (price * Math.max(0, 100 - percents.reduce((sum, o) => sum + o.value, 0))) / 100
    : percents.reduce((p, o) => (p * (100 - o.value)) / 100, price);
  return Math.max(0, offers.filter((o) => o.kind === 'amount').reduce((p, o) => p - o.value, percent));
}

/** { price, offers[] } of the cheapest combination for one price-book row, or { unmeasured }. */
export function lowest(entry, offers, how) {
  const mine = offers.filter((o) => o.products.includes(entry.product) && (o.kind === 'percent' || o.currency === entry.currency));
  const stacking = mine.filter((a) => mine.some((b) => a !== b && stacks(a, b) && overlap(a, b)));
  if (stacking.length > MAX_STACKING) return { unmeasured: `${stacking.length} offers stack on it, and this check compares at most ${MAX_STACKING}` };
  const sets = combinations(mine);
  if (!COMBINATIONS.includes(how) && sets.some((set) => set.filter((o) => o.kind === 'percent').length > 1)) {
    return { unmeasured: `percentages stack on it: does the shop add them or apply one after another? Set sales.promotions.percentCombination to "${COMBINATIONS.join('" or "')}" in .emberdoor/config.json` };
  }
  return sets.reduce(
    (best, set) => { const price = priceAfter(entry.price, set, how); return price < best.price ? { price, offers: set.map((o) => o.id) } : best; },
    { price: entry.price, offers: [] },
  );
}
