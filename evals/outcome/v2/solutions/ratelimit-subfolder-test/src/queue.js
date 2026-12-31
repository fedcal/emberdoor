/** Requests waiting for a token, first in, first out. */
export class Queue {
  constructor() {
    this.items = [];
  }

  add(item) {
    this.items = [...this.items, item];
  }

  /** The oldest item, removed from the queue; undefined when it is empty. */
  next() {
    const [first, ...rest] = this.items;
    this.items = rest;
    return first;
  }

  size() {
    return this.items.length;
  }
}
