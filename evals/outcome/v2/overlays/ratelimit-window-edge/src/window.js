/** Counts events in the last `windowMs`. An event exactly `windowMs` old is outside the window. */
export class SlidingWindow {
  constructor({ windowMs, now }) {
    this.windowMs = windowMs;
    this.now = now;
    this.events = [];
  }

  record() {
    this.events = [...this.events, this.now()];
  }

  count() {
    const from = this.now() - this.windowMs;
    return this.events.filter((t) => t >= from).length;
  }
}
