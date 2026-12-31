/**
 * What a paid run will use, said before it starts, and whether it may start (REQ-DELIV-066).
 * Node standard library only. Nothing here starts anything: lib/start.mjs does.
 *
 *   priceOf(root, model, kernel)       -> { known, input, output, currency, asOf } | { known: false }
 *   noticeOf({ item, model, limitUsd, price })   -> [line]
 *   saysYes(answer)              -> boolean     the one word that starts anything
 *   mayStart({ interactive, limitUsd, answer })  -> { start, reason }
 *
 * The price is the user's own file, with the day it was read. A price that is missing, zero, without a day or
 * for another model is unknown: none is taken from this program.
 */
import { stateFiles } from './state-folders.mjs';

const MAX_BYTES = 256 * 1024;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CURRENCY = /^[A-Z]{3}$/;
const UNKNOWN = Object.freeze({ known: false });
const isPrice = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** The first price file of the project that can be read, or null. It is read from inside the project only. */
function readPrices(root, kernel) {
  for (const file of stateFiles(root, 'economics', 'pricing.json')) {
    try {
      const text = kernel.readInside(root, file);
      if (text !== null && Buffer.byteLength(text) <= MAX_BYTES) return JSON.parse(text);
    } catch { /* not a price file: the price stays unknown */ }
  }
  return null;
}

export function priceOf(root, model, kernel) {
  const prices = model ? readPrices(root, kernel) : null;
  const own = prices?.models && Object.hasOwn(prices.models, model) ? prices.models[model] : null;
  if (!isPrice(own?.inputPerMTok) || !isPrice(own?.outputPerMTok) || !DAY.test(prices.asOf) || !CURRENCY.test(prices.currency)) return UNKNOWN;
  return { known: true, input: own.inputPerMTok, output: own.outputPerMTok, currency: prices.currency, asOf: prices.asOf };
}

export function noticeOf({ item, model, limitUsd, price }) {
  return [
    `What this will use: Claude Code, one run without a person, on item ${item}, ${model ? `with the model ${model}` : 'with the model of your own settings'}. It is paid on your account.`,
    price.known
      ? `Price: ${price.input} ${price.currency} per million tokens in, ${price.output} ${price.currency} per million out, read on ${price.asOf}, from your price file. How many tokens the run will use is not known.`
      : 'Price: price unknown. No price with a date for this model is in economics/pricing.json of your state folder.',
    limitUsd
      ? `Limit: ${limitUsd} USD, given to Claude Code as --max-budget-usd. It is an estimate made on this machine, and not the bill.`
      : 'Limit: no limit is set (limits.modelUsdPerRun in the delivery file).',
  ];
}

const YES = /^(y|yes)$/i;
export const saysYes = (answer) => YES.test(String(answer ?? '').trim());
export function mayStart({ interactive, limitUsd, answer }) {
  if (!interactive) return limitUsd ? { start: true, reason: null } : { start: false, reason: 'nobody is there to say yes, and no limit is set: write limits.modelUsdPerRun in the delivery file' };
  return saysYes(answer) ? { start: true, reason: null } : { start: false, reason: 'the answer was not yes' };
}
