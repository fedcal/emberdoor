/**
 * Token bucket. Holds at most `capacity` tokens and refills `refillPerSecond` tokens per second,
 * continuously. The clock is injected so that tests are deterministic: `now()` returns ms.
 */
export class TokenBucket {
  constructor({ capacity, refillPerSecond, now = Date.now }) {
    if (!(capacity > 0) || !(refillPerSecond > 0)) throw new RangeError('capacity and refillPerSecond must be positive');
    this.capacity = capacity;
    this.refillPerSecond = refillPerSecond;
    this.now = now;
    this.tokens = capacity;
    this.last = now();
  }

  /** Take `count` tokens if they are available; returns whether they were taken. */
  tryRemove(count = 1) {
    const t = this.now();
    const elapsed = t - this.last;
    this.tokens = Math.min(this.capacity, this.tokens + (elapsed / 1000) * this.refillPerSecond);
    this.last = t;
    if (this.tokens >= count) {
      this.tokens -= count;
      return true;
    }
    return false;
  }

  /** Tokens available right now, without taking any. */
  available() {
    const t = this.now();
    const elapsed = t - this.last;
    return Math.min(this.capacity, this.tokens + (elapsed / 1000) * this.refillPerSecond);
  }

  /** Whole milliseconds until `count` tokens are available; 0 when they already are. */
  msUntil(count) {
    if (count > this.capacity) throw new RangeError('count is above the capacity');
    return Math.ceil(Math.max(0, count - this.available()) / this.refillPerSecond * 1000);
  }
}
