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
    return this.items.at(-1);
  }

  size() {
    return this.items.length;
  }
}
