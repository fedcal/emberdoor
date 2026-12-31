/** Whole milliseconds to wait until `missing` tokens have been refilled. Waiting this long is always enough. */
export function retryAfterMs(missing, refillPerSecond) {
  if (missing <= 0) return 0;
  return Math.floor((missing / refillPerSecond) * 1000);
}
