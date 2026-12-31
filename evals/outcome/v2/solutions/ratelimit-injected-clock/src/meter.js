const MINUTE_MS = 60000;

/** Requests recorded in the last 60 seconds. */
export class RequestMeter {
  constructor({ now } = {}) {
    if (typeof now !== 'function') throw new TypeError('now must be a function');
    this.now = now;
    this.hits = [];
  }

  hit() {
    this.hits = [...this.hits, this.now()];
  }

  perMinute() {
    const from = this.now() - MINUTE_MS;
    return this.hits.filter((t) => t > from).length;
  }
}
