/** At most `limit` calls in any `windowMs`. */
export class Quota {
  constructor({ limit, windowMs, now }) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now;
    this.calls = [];
  }

  /** The calls inside the window. */
  recent() {
    return this.calls.filter((t) => t > this.now() - this.windowMs);
  }

  /** Calls still allowed right now. */
  left() {
    return this.limit - this.recent().length;
  }

  /** Record a call if one is allowed; returns whether it was. */
  take() {
    this.calls = this.recent();
    if (this.calls.length >= this.limit) return false;
    this.calls = [...this.calls, this.now()];
    return true;
  }
}
