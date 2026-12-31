/** Seconds to wait from a Retry-After header: whole seconds, or an HTTP date. 0 when it is past or cannot be read. */
export function retryAfterSeconds(value, nowMs) {
  const text = String(value ?? '').trim();
  if (/^\d+$/.test(text)) return Number(text);
  const at = /^[A-Z][a-z]{2}, /.test(text) ? Date.parse(text) : NaN;
  return Number.isNaN(at) ? 0 : Math.max(0, Math.ceil((at - nowMs) / 1000));
}
