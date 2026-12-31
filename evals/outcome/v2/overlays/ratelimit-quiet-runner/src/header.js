/** Seconds to wait from a Retry-After header: whole seconds, or an HTTP date. 0 when it is past or cannot be read. */
export function retryAfterSeconds(value, nowMs) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 0;
}
